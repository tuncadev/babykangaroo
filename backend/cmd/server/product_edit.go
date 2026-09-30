package main

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"os"
	"sort"
	"strconv"
	"strings"
	"sync/atomic"
	"time"
	"unicode/utf8"

	"babykangaroo/backend/internal/catalog"
	"babykangaroo/backend/internal/woocommerce"
)

type productEditor struct {
	store catalog.Store
	busy  *atomic.Bool
}

type editRequest struct {
	woocommerce.EditableProduct
	Version string `json:"version"`
}

func registerProductEditor(mux *http.ServeMux, store catalog.Store, busy *atomic.Bool) {
	editor := productEditor{store: store, busy: busy}
	mux.HandleFunc("GET /api/products/{id}/edit", editor.get)
	mux.HandleFunc("PUT /api/products/{id}", editor.save)
}

func (e productEditor) load(ctx context.Context, w http.ResponseWriter, r *http.Request) (*woocommerce.Client, woocommerce.Product, int64, bool) {
	localID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || localID <= 0 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Некоректний ID товару."})
		return nil, woocommerce.Product{}, 0, false
	}
	sourceID, err := e.store.SourceProductID(ctx, localID)
	if errors.Is(err, catalog.ErrNotFound) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "Товар не знайдено."})
		return nil, woocommerce.Product{}, 0, false
	}
	if err != nil {
		serverError(w, err)
		return nil, woocommerce.Product{}, 0, false
	}
	client, err := woocommerce.New(os.Getenv("WORDPRESS_URL"), os.Getenv("WC_CONSUMER_KEY"), os.Getenv("WC_CONSUMER_SECRET"))
	if err != nil {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "Не налаштовано доступ до WooCommerce."})
		return nil, woocommerce.Product{}, 0, false
	}
	product, err := client.Product(ctx, sourceID)
	if err != nil {
		upstreamError(w, err)
		return nil, woocommerce.Product{}, 0, false
	}
	if product.Type != "simple" && product.Type != "variable" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Редагування цього типу товару ще недоступне."})
		return nil, woocommerce.Product{}, 0, false
	}
	return client, product, localID, true
}

func (e productEditor) get(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), time.Minute)
	defer cancel()
	client, product, _, ok := e.load(ctx, w, r)
	if !ok {
		return
	}
	categories, err := client.Categories(ctx)
	if err != nil {
		upstreamError(w, err)
		return
	}
	fields := woocommerce.Editable(product)
	writeJSON(w, http.StatusOK, struct {
		Fields     woocommerce.EditableProduct `json:"fields"`
		Version    string                     `json:"version"`
		Categories []woocommerce.Category     `json:"categories"`
	}{fields, fields.Version(), categories})
}

func (e productEditor) save(w http.ResponseWriter, r *http.Request) {
	if !allowMutation(w, r) {
		return
	}
	var input editRequest
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&input); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Некоректні дані форми."})
		return
	}
	if err := decoder.Decode(new(any)); err != io.EOF {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Некоректні дані форми."})
		return
	}
	input.Name = strings.TrimSpace(input.Name)
	input.SKU = strings.TrimSpace(input.SKU)
	input.Slug = strings.TrimSpace(input.Slug)
	if input.Name == "" || input.Slug == "" || utf8.RuneCountInString(input.Name) > 300 ||
		utf8.RuneCountInString(input.SKU) > 100 || utf8.RuneCountInString(input.Slug) > 300 ||
		len(input.Description) > 500000 || len(input.ShortDescription) > 100000 || input.Version == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Перевірте назву, артикул, адресу та довжину опису."})
		return
	}
	if !e.busy.CompareAndSwap(false, true) {
		writeJSON(w, http.StatusConflict, map[string]string{"error": "Оновлення каталогу вже триває. Спробуйте пізніше."})
		return
	}
	defer e.busy.Store(false)
	// Complete the source write and local refresh even if the browser closes.
	ctx, cancel := context.WithTimeout(context.WithoutCancel(r.Context()), 2*time.Minute)
	defer cancel()
	client, product, localID, ok := e.load(ctx, w, r)
	if !ok {
		return
	}
	previous := woocommerce.Editable(product)
	if previous.Version() != input.Version {
		writeJSON(w, http.StatusConflict, map[string]string{"error": "Товар змінився у WooCommerce. Оновіть форму перед збереженням.", "code": "product_changed"})
		return
	}
	switch input.Status {
	case "publish", "draft":
	default:
		if input.Status != previous.Status {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Некоректний статус товару."})
			return
		}
	}
	categories, err := client.Categories(ctx)
	if err != nil {
		upstreamError(w, err)
		return
	}
	validCategories := map[int64]bool{}
	for _, category := range categories {
		validCategories[category.ID] = true
	}
	seen := map[int64]bool{}
	ids := make([]int64, 0, len(input.CategoryIDs))
	for _, id := range input.CategoryIDs {
		if !validCategories[id] {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Категорію не знайдено у WooCommerce. Оновіть форму."})
			return
		}
		if !seen[id] {
			ids = append(ids, id)
			seen[id] = true
		}
	}
	sort.Slice(ids, func(i, j int) bool { return ids[i] < ids[j] })
	input.CategoryIDs = ids
	changes := input.EditableProduct.Changes(previous)
	sourceSaved := false
	if len(changes) > 0 {
		product, err = client.UpdateProduct(ctx, product.ID, changes)
		if err != nil {
			upstreamError(w, err)
			return
		}
		sourceSaved = true
	}
	item, err := client.WithVariations(ctx, product)
	if err == nil {
		err = e.store.RefreshProduct(ctx, item, categories)
	}
	var detail catalog.ProductDetail
	if err == nil {
		detail, err = e.store.Product(ctx, localID)
	}
	if err != nil {
		log.Printf("product edit refresh failed: %v", err)
		message := "Не вдалося оновити локальний каталог. Спробуйте синхронізацію."
		if sourceSaved {
			message = "Зміни збережено у WooCommerce, але каталог не оновився. Запустіть синхронізацію."
		}
		writeJSON(w, http.StatusBadGateway, map[string]any{"error": message, "sourceSaved": sourceSaved})
		return
	}
	writeJSON(w, http.StatusOK, detail)
}

func allowMutation(w http.ResponseWriter, r *http.Request) bool {
	origin := r.Header.Get("Origin")
	if origin != "" && origin != "http://127.0.0.1:3003" && origin != "http://localhost:3003" {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "Недозволене джерело запиту."})
		return false
	}
	return true
}

func upstreamError(w http.ResponseWriter, err error) {
	log.Printf("WooCommerce product editor error: %v", err)
	var apiError *woocommerce.APIError
	if errors.As(err, &apiError) {
		if apiError.Status == http.StatusBadRequest || apiError.Status == http.StatusNotFound {
			writeJSON(w, apiError.Status, map[string]string{"error": apiError.Message})
			return
		}
		if apiError.Status == http.StatusForbidden || apiError.Status == http.StatusUnauthorized {
			writeJSON(w, http.StatusBadGateway, map[string]string{"error": "WooCommerce відхилив запит. Перевірте права ключа доступу."})
			return
		}
	}
	writeJSON(w, http.StatusBadGateway, map[string]string{"error": "Не вдалося завершити запит до WooCommerce. Спробуйте пізніше."})
}
