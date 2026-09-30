package main

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"os"
	"strconv"
	"strings"
	"sync/atomic"
	"time"

	"babykangaroo/backend/internal/catalog"
	"babykangaroo/backend/internal/woocommerce"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
)

func main() {
	_ = godotenv.Load()
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		log.Fatal("DATABASE_URL is required")
	}
	db, err := pgxpool.New(context.Background(), dsn)
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := db.Ping(ctx); err != nil {
		log.Fatal(err)
	}
	store := catalog.Store{DB: db}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/products", func(w http.ResponseWriter, r *http.Request) {
		rows, err := store.Products(r.Context())
		if err != nil {
			serverError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, rows)
	})
	mux.HandleFunc("GET /api/products/{id}", func(w http.ResponseWriter, r *http.Request) {
		id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
		if err != nil || id <= 0 {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Некоректний ID товару."})
			return
		}
		item, err := store.Product(r.Context(), id)
		if errors.Is(err, catalog.ErrNotFound) {
			writeJSON(w, http.StatusNotFound, map[string]string{"error": "Товар не знайдено."})
		} else if err != nil {
			serverError(w, err)
		} else {
			writeJSON(w, http.StatusOK, item)
		}
	})
	var syncing atomic.Bool
	mux.HandleFunc("POST /api/sync/products", func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" && origin != "http://127.0.0.1:3003" && origin != "http://localhost:3003" {
			writeJSON(w, http.StatusForbidden, map[string]string{"error": "Недозволене джерело запиту."})
			return
		}
		if !syncing.CompareAndSwap(false, true) {
			writeJSON(w, http.StatusConflict, map[string]string{"error": "Синхронізація вже триває."})
			return
		}
		defer syncing.Store(false)
		client, err := woocommerce.New(os.Getenv("WORDPRESS_URL"), os.Getenv("WC_CONSUMER_KEY"), os.Getenv("WC_CONSUMER_SECRET"))
		if err != nil {
			writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "Не налаштовано доступ до WooCommerce."})
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 10*time.Minute)
		defer cancel()
		data, err := client.FetchCatalog(ctx)
		if err != nil {
			log.Printf("WooCommerce sync fetch failed: %v", err)
			writeJSON(w, http.StatusBadGateway, map[string]string{"error": "Не вдалося прочитати каталог WooCommerce."})
			return
		}
		result, err := store.Sync(ctx, data)
		if err != nil {
			log.Printf("WooCommerce sync save failed: %v", err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Не вдалося зберегти каталог."})
			return
		}
		writeJSON(w, http.StatusOK, result)
	})
	addr := os.Getenv("LISTEN_ADDR")
	if addr == "" {
		addr = "127.0.0.1:8083"
	}
	if !strings.HasPrefix(addr, "127.0.0.1:") && !strings.HasPrefix(addr, "localhost:") {
		log.Fatal("admin API must bind to loopback")
	}
	log.Printf("BabyKangaroo catalog API listening on %s", addr)
	server := &http.Server{Addr: addr, Handler: mux, ReadHeaderTimeout: 10 * time.Second}
	log.Fatal(server.ListenAndServe())
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func serverError(w http.ResponseWriter, err error) {
	log.Printf("catalog API error: %v", err)
	writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Помилка каталогу."})
}
