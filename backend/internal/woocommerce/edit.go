package woocommerce

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"sort"
	"strings"
)

type APIError struct {
	Status  int
	Message string
}

func (e *APIError) Error() string { return e.Message }

type EditableProduct struct {
	Name             string  `json:"name"`
	SKU              string  `json:"sku"`
	Slug             string  `json:"slug"`
	Status           string  `json:"status"`
	ShortDescription string  `json:"shortDescription"`
	Description      string  `json:"description"`
	CategoryIDs      []int64 `json:"categoryIds"`
}

func Editable(product Product) EditableProduct {
	ids := make([]int64, 0, len(product.Categories))
	for _, category := range product.Categories {
		ids = append(ids, category.ID)
	}
	sort.Slice(ids, func(i, j int) bool { return ids[i] < ids[j] })
	return EditableProduct{product.Name, product.SKU, product.Slug, product.Status,
		product.ShortDescription, product.Description, ids}
}

func (p EditableProduct) Version() string {
	body, _ := json.Marshal(p)
	hash := sha256.Sum256(body)
	return hex.EncodeToString(hash[:])
}

// Only edited fields are sent, preserving other WooCommerce product settings.
func (p EditableProduct) Changes(previous EditableProduct) map[string]any {
	changes := map[string]any{}
	fields := []struct{ key, value, old string }{
		{"name", p.Name, previous.Name}, {"sku", p.SKU, previous.SKU},
		{"slug", p.Slug, previous.Slug}, {"status", p.Status, previous.Status},
		{"short_description", p.ShortDescription, previous.ShortDescription},
		{"description", p.Description, previous.Description},
	}
	for _, field := range fields {
		if field.value != field.old {
			changes[field.key] = field.value
		}
	}
	newIDs, _ := json.Marshal(p.CategoryIDs)
	oldIDs, _ := json.Marshal(previous.CategoryIDs)
	if !bytes.Equal(newIDs, oldIDs) {
		categories := make([]map[string]int64, 0, len(p.CategoryIDs))
		for _, id := range p.CategoryIDs {
			categories = append(categories, map[string]int64{"id": id})
		}
		changes["categories"] = categories
	}
	return changes
}

func (c *Client) Product(ctx context.Context, id int64) (Product, error) {
	var product Product
	err := c.request(ctx, http.MethodGet, fmt.Sprintf("/wc/v3/products/%d", id), url.Values{"context": {"edit"}}, nil, &product)
	return product, err
}

func (c *Client) UpdateProduct(ctx context.Context, id int64, changes map[string]any) (Product, error) {
	var product Product
	err := c.request(ctx, http.MethodPut, fmt.Sprintf("/wc/v3/products/%d", id), nil, changes, &product)
	return product, err
}

func (c *Client) WithVariations(ctx context.Context, product Product) (ProductWithVariations, error) {
	item := ProductWithVariations{Product: product}
	if product.Type == "variable" {
		var err error
		item.Variations, err = c.Variations(ctx, product.ID)
		return item, err
	}
	item.Variations = []Variation{{ID: product.ID, SKU: product.SKU, Status: product.Status,
		Price: product.Price, Purchasable: product.Purchasable, ManageStock: product.ManageStock,
		StockQuantity: product.StockQuantity}}
	return item, nil
}

func (c *Client) request(ctx context.Context, method, route string, params url.Values, payload, out any) error {
	u := *c.base
	u.Path = strings.TrimRight(u.Path, "/") + "/index.php"
	q := u.Query()
	q.Set("rest_route", route)
	for key, values := range params {
		q[key] = values
	}
	u.RawQuery = q.Encode()
	var body io.Reader
	if payload != nil {
		encoded, err := json.Marshal(payload)
		if err != nil {
			return err
		}
		body = bytes.NewReader(encoded)
	}
	req, err := http.NewRequestWithContext(ctx, method, u.String(), body)
	if err != nil {
		return err
	}
	req.SetBasicAuth(c.key, c.secret)
	req.Header.Set("Accept", "application/json")
	if payload != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := c.http.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	limited := io.LimitReader(resp.Body, 16<<20)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		var failure struct{ Message string `json:"message"` }
		_ = json.NewDecoder(limited).Decode(&failure)
		if failure.Message == "" {
			failure.Message = fmt.Sprintf("WooCommerce: HTTP %d", resp.StatusCode)
		}
		return &APIError{Status: resp.StatusCode, Message: failure.Message}
	}
	return json.NewDecoder(limited).Decode(out)
}
