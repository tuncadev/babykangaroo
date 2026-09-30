package woocommerce

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

type Image struct {
	Src string `json:"src"`
	Alt string `json:"alt"`
}

type Category struct {
	ID          int64  `json:"id"`
	Parent      int64  `json:"parent"`
	Slug        string `json:"slug"`
	Name        string `json:"name"`
	Description string `json:"description"`
	MenuOrder   int    `json:"menu_order"`
	Image       Image  `json:"image"`
}

type ProductCategory struct {
	ID   int64  `json:"id"`
	Name string `json:"name"`
}

type Attribute struct {
	ID       int64    `json:"id"`
	Name     string   `json:"name"`
	Slug     string   `json:"slug"`
	Position int      `json:"position"`
	Options  []string `json:"options"`
}

type SelectedAttribute struct {
	ID     int64  `json:"id"`
	Name   string `json:"name"`
	Option string `json:"option"`
}

type Product struct {
	ID               int64             `json:"id"`
	Name             string            `json:"name"`
	Slug             string            `json:"slug"`
	SKU              string            `json:"sku"`
	Type             string            `json:"type"`
	Status           string            `json:"status"`
	Description      string            `json:"description"`
	ShortDescription string            `json:"short_description"`
	Price            string            `json:"price"`
	Purchasable      bool              `json:"purchasable"`
	ManageStock      bool              `json:"manage_stock"`
	StockQuantity    *int64            `json:"stock_quantity"`
	Categories       []ProductCategory `json:"categories"`
	Images           []Image           `json:"images"`
	Attributes       []Attribute       `json:"attributes"`
}

type Variation struct {
	ID            int64               `json:"id"`
	SKU           string              `json:"sku"`
	Status        string              `json:"status"`
	Price         string              `json:"price"`
	Purchasable   bool                `json:"purchasable"`
	ManageStock   bool                `json:"manage_stock"`
	StockQuantity *int64              `json:"stock_quantity"`
	Image         Image               `json:"image"`
	Attributes    []SelectedAttribute `json:"attributes"`
}

type Catalog struct {
	Categories []Category
	Products   []ProductWithVariations
}

type ProductWithVariations struct {
	Product    Product
	Variations []Variation
}

type Client struct {
	base   *url.URL
	key    string
	secret string
	http   *http.Client
}

func New(baseURL, key, secret string) (*Client, error) {
	if key == "" || secret == "" {
		return nil, fmt.Errorf("WooCommerce read credentials are required")
	}
	base, err := url.Parse(baseURL)
	if err != nil || base.Scheme == "" || base.Host == "" {
		return nil, fmt.Errorf("invalid WORDPRESS_URL")
	}
	if base.Scheme != "https" && base.Hostname() != "127.0.0.1" && base.Hostname() != "localhost" {
		return nil, fmt.Errorf("WORDPRESS_URL must use HTTPS")
	}
	return &Client{base: base, key: key, secret: secret, http: &http.Client{Timeout: 40 * time.Second}}, nil
}

func (c *Client) page(ctx context.Context, route string, page int, out any) error {
	u := *c.base
	u.Path = strings.TrimRight(u.Path, "/") + "/index.php"
	q := u.Query()
	q.Set("rest_route", route)
	q.Set("per_page", "100")
	q.Set("page", strconv.Itoa(page))
	if route == "/wc/v3/products" || strings.HasSuffix(route, "/variations") {
		q.Set("status", "any")
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u.String(), nil)
	if err != nil {
		return err
	}
	req.SetBasicAuth(c.key, c.secret)
	req.Header.Set("Accept", "application/json")
	resp, err := c.http.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("WooCommerce %s page %d returned HTTP %d", route, page, resp.StatusCode)
	}
	return json.NewDecoder(io.LimitReader(resp.Body, 16<<20)).Decode(out)
}

func (c *Client) Categories(ctx context.Context) ([]Category, error) {
	var all []Category
	for page := 1; ; page++ {
		var rows []Category
		if err := c.page(ctx, "/wc/v3/products/categories", page, &rows); err != nil {
			return nil, err
		}
		all = append(all, rows...)
		if len(rows) < 100 {
			return all, nil
		}
	}
}

func (c *Client) Products(ctx context.Context) ([]Product, error) {
	var all []Product
	for page := 1; ; page++ {
		var rows []Product
		if err := c.page(ctx, "/wc/v3/products", page, &rows); err != nil {
			return nil, err
		}
		all = append(all, rows...)
		if len(rows) < 100 {
			return all, nil
		}
	}
}

func (c *Client) Variations(ctx context.Context, productID int64) ([]Variation, error) {
	var all []Variation
	for page := 1; ; page++ {
		var rows []Variation
		route := fmt.Sprintf("/wc/v3/products/%d/variations", productID)
		if err := c.page(ctx, route, page, &rows); err != nil {
			return nil, err
		}
		all = append(all, rows...)
		if len(rows) < 100 {
			return all, nil
		}
	}
}

func (c *Client) FetchCatalog(ctx context.Context) (Catalog, error) {
	categories, err := c.Categories(ctx)
	if err != nil {
		return Catalog{}, err
	}
	products, err := c.Products(ctx)
	if err != nil {
		return Catalog{}, err
	}
	result := Catalog{Categories: categories}
	for _, product := range products {
		if product.Type != "simple" && product.Type != "variable" {
			continue
		}
		item := ProductWithVariations{Product: product}
		if product.Type == "variable" {
			item.Variations, err = c.Variations(ctx, product.ID)
			if err != nil {
				return Catalog{}, err
			}
		} else {
			item.Variations = []Variation{{ID: product.ID, SKU: product.SKU, Status: product.Status, Price: product.Price, Purchasable: product.Purchasable, ManageStock: product.ManageStock, StockQuantity: product.StockQuantity}}
		}
		result.Products = append(result.Products, item)
	}
	return result, nil
}
