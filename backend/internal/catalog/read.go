package catalog

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5/pgtype"
)

var ErrNotFound = errors.New("product not found")

type ProductRow struct {
	ID             int64  `json:"id"`
	SKU            string `json:"sku"`
	Name           string `json:"name"`
	Type           string `json:"type"`
	Status         string `json:"status"`
	Currency       string `json:"currency"`
	Category       string `json:"category"`
	Image          string `json:"image"`
	VariantCount   int64  `json:"variantCount"`
	MinPriceMinor  *int64 `json:"minPriceMinor"`
	StockAvailable *int64 `json:"stockAvailable"`
}

type VariantRow struct {
	ID            int64  `json:"id"`
	SKU           string `json:"sku"`
	Options       string `json:"options"`
	PriceMinor    *int64 `json:"priceMinor"`
	Purchasable   bool   `json:"purchasable"`
	Available     *int64 `json:"available"`
}

type ProductDetail struct {
	ProductRow
	Variants []VariantRow `json:"variants"`
}

func (s Store) Products(ctx context.Context) ([]ProductRow, error) {
	return s.products(ctx, nil)
}

func (s Store) Product(ctx context.Context, id int64) (ProductDetail, error) {
	rows, err := s.products(ctx, &id)
	if err != nil {
		return ProductDetail{}, err
	}
	if len(rows) == 0 {
		return ProductDetail{}, ErrNotFound
	}
	detail := ProductDetail{ProductRow: rows[0], Variants: []VariantRow{}}
	query, err := s.DB.Query(ctx, `SELECT v.id, v.sku, v.price_minor, v.purchasable,
		vs.on_hand - vs.reserved,
		COALESCE((SELECT string_agg(av.label, ' · ' ORDER BY a.sort_order, av.sort_order)
			FROM variant_attribute_values vv
			JOIN attribute_values av ON av.id=vv.attribute_value_id
			JOIN attributes a ON a.id=vv.attribute_id WHERE vv.variant_id=v.id), '')
		FROM variants v LEFT JOIN variant_stock vs ON vs.variant_id=v.id
		WHERE v.product_id=$1 ORDER BY v.sort_order, v.id`, id)
	if err != nil {
		return ProductDetail{}, err
	}
	defer query.Close()
	for query.Next() {
		var item VariantRow
		var price, available pgtype.Int8
		if err := query.Scan(&item.ID, &item.SKU, &price, &item.Purchasable, &available, &item.Options); err != nil {
			return ProductDetail{}, err
		}
		item.PriceMinor = optionalInt(price)
		item.Available = optionalInt(available)
		detail.Variants = append(detail.Variants, item)
	}
	return detail, query.Err()
}

func (s Store) products(ctx context.Context, id *int64) ([]ProductRow, error) {
	query, err := s.DB.Query(ctx, `SELECT p.id, p.sku, p.name, p.product_type, p.status,
		p.currency, COALESCE((SELECT c.name FROM product_categories pc
			JOIN categories c ON c.id=pc.category_id WHERE pc.product_id=p.id
			ORDER BY pc.is_primary DESC, c.name LIMIT 1), ''),
		COALESCE((SELECT i.url FROM product_images i WHERE i.product_id=p.id
			ORDER BY (i.variant_id IS NOT NULL), i.sort_order, i.id LIMIT 1), ''),
		(SELECT count(*) FROM variants v WHERE v.product_id=p.id),
		(SELECT min(v.price_minor) FROM variants v WHERE v.product_id=p.id),
		(SELECT sum(vs.on_hand - vs.reserved) FROM variants v
			JOIN variant_stock vs ON vs.variant_id=v.id WHERE v.product_id=p.id)
		FROM products p WHERE ($1::bigint IS NULL OR p.id=$1)
		ORDER BY p.name, p.id`, id)
	if err != nil {
		return nil, err
	}
	defer query.Close()
	result := []ProductRow{}
	for query.Next() {
		var row ProductRow
		var price, stock pgtype.Int8
		if err := query.Scan(&row.ID, &row.SKU, &row.Name, &row.Type, &row.Status,
			&row.Currency, &row.Category, &row.Image, &row.VariantCount, &price, &stock); err != nil {
			return nil, err
		}
		row.MinPriceMinor = optionalInt(price)
		row.StockAvailable = optionalInt(stock)
		result = append(result, row)
	}
	return result, query.Err()
}

func optionalInt(value pgtype.Int8) *int64 {
	if !value.Valid {
		return nil
	}
	return &value.Int64
}
