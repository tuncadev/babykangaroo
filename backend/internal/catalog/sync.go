package catalog

import (
	"context"
	"fmt"
	"sort"
	"strconv"
	"strings"
	"time"

	"babykangaroo/backend/internal/woocommerce"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Store struct {
	DB *pgxpool.Pool
}

type SyncResult struct {
	Categories int       `json:"categories"`
	Products   int       `json:"products"`
	Variants   int       `json:"variants"`
	SyncedAt   time.Time `json:"syncedAt"`
}

func (s Store) Sync(ctx context.Context, data woocommerce.Catalog) (SyncResult, error) {
	tx, err := s.DB.Begin(ctx)
	if err != nil {
		return SyncResult{}, err
	}
	defer tx.Rollback(ctx)
	categoryIDs, err := syncCategories(ctx, tx, data.Categories)
	if err != nil {
		return SyncResult{}, err
	}
	result := SyncResult{Categories: len(data.Categories), Products: len(data.Products), SyncedAt: time.Now().UTC()}
	seenProducts := make([]string, 0, len(data.Products))
	for _, item := range data.Products {
		count, syncErr := syncProduct(ctx, tx, item, categoryIDs)
		if syncErr != nil {
			return SyncResult{}, fmt.Errorf("product %d: %w", item.Product.ID, syncErr)
		}
		result.Variants += count
		seenProducts = append(seenProducts, wcID(item.Product.ID))
	}
	_, err = tx.Exec(ctx, `UPDATE products SET status='archived', updated_at=now()
		WHERE source_id LIKE 'wc:%' AND NOT (source_id = ANY($1)) AND status <> 'archived'`, seenProducts)
	if err != nil {
		return SyncResult{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return SyncResult{}, err
	}
	return result, nil
}

// RefreshProduct updates one source product without archiving the rest of the catalog.
func (s Store) RefreshProduct(ctx context.Context, item woocommerce.ProductWithVariations, categories []woocommerce.Category) error {
	tx, err := s.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	ids, err := syncCategories(ctx, tx, categories)
	if err != nil {
		return err
	}
	if _, err = syncProduct(ctx, tx, item, ids); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func syncCategories(ctx context.Context, tx pgx.Tx, categories []woocommerce.Category) (map[int64]int64, error) {
	categoryIDs := make(map[int64]int64, len(categories))
	for _, source := range categories {
		var id int64
		err := tx.QueryRow(ctx, `INSERT INTO categories (source_id, slug, name, description, image_url, sort_order)
			VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (source_id) DO UPDATE SET
			slug=EXCLUDED.slug, name=EXCLUDED.name, description=EXCLUDED.description,
			image_url=EXCLUDED.image_url, sort_order=EXCLUDED.sort_order RETURNING id`,
			wcID(source.ID), source.Slug, source.Name, source.Description, source.Image.Src, source.MenuOrder).Scan(&id)
		if err != nil {
			return nil, fmt.Errorf("category %d: %w", source.ID, err)
		}
		categoryIDs[source.ID] = id
	}
	for _, source := range categories {
		var parent any
		if source.Parent != 0 {
			id, ok := categoryIDs[source.Parent]
			if !ok {
				return nil, fmt.Errorf("category %d has unknown parent %d", source.ID, source.Parent)
			}
			parent = id
		}
		if _, err := tx.Exec(ctx, "UPDATE categories SET parent_id=$1 WHERE id=$2", parent, categoryIDs[source.ID]); err != nil {
			return nil, err
		}
	}
	return categoryIDs, nil
}

func syncProduct(ctx context.Context, tx pgx.Tx, item woocommerce.ProductWithVariations, categories map[int64]int64) (int, error) {
	source := item.Product
	status := "draft"
	if source.Status == "publish" {
		status = "published"
	} else if source.Status == "trash" {
		status = "archived"
	}
	sku := source.SKU
	if sku == "" {
		sku = "wc-product-" + strconv.FormatInt(source.ID, 10)
	}
	var productID int64
	err := tx.QueryRow(ctx, `INSERT INTO products
		(source_id,sku,slug,name,product_type,status,excerpt,description_html,currency)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'UAH') ON CONFLICT (source_id) DO UPDATE SET
		sku=EXCLUDED.sku, slug=EXCLUDED.slug, name=EXCLUDED.name,
		product_type=EXCLUDED.product_type, status=EXCLUDED.status,
		excerpt=EXCLUDED.excerpt, description_html=EXCLUDED.description_html,
		updated_at=now() RETURNING id`, wcID(source.ID), sku, source.Slug, source.Name,
		source.Type, status, source.ShortDescription, source.Description).Scan(&productID)
	if err != nil {
		return 0, err
	}
	if _, err = tx.Exec(ctx, "DELETE FROM product_categories WHERE product_id=$1", productID); err != nil {
		return 0, err
	}
	for position, category := range source.Categories {
		id, ok := categories[category.ID]
		if !ok {
			return 0, fmt.Errorf("unknown category %d", category.ID)
		}
		if _, err = tx.Exec(ctx, `INSERT INTO product_categories (product_id,category_id,is_primary)
			VALUES ($1,$2,$3)`, productID, id, position == 0); err != nil {
			return 0, err
		}
	}
	// Images are source-owned. Refresh them after removing their old variant links.
	if _, err = tx.Exec(ctx, "DELETE FROM product_images WHERE product_id=$1", productID); err != nil {
		return 0, err
	}
	attributeIDs := map[string]int64{}
	for _, attribute := range source.Attributes {
		id, e := upsertAttribute(ctx, tx, attribute.Name, attribute.Slug, attribute.Position)
		if e != nil {
			return 0, e
		}
		attributeIDs[attributeKey(attribute.ID, attribute.Name)] = id
		for position, value := range attribute.Options {
			if _, e = upsertProductValue(ctx, tx, productID, id, value, position); e != nil {
				return 0, e
			}
		}
	}
	seenVariants := make([]string, 0, len(item.Variations))
	for position, variation := range item.Variations {
		selections := map[int64]int64{}
		for _, option := range variation.Attributes {
			if strings.TrimSpace(option.Option) == "" {
				continue
			}
			attributeID, ok := attributeIDs[attributeKey(option.ID, option.Name)]
			if !ok {
				attributeID, err = upsertAttribute(ctx, tx, option.Name, "", 0)
				if err != nil {
					return 0, err
				}
				attributeIDs[attributeKey(option.ID, option.Name)] = attributeID
			}
			valueID, e := upsertProductValue(ctx, tx, productID, attributeID, option.Option, 0)
			if e != nil {
				return 0, e
			}
			selections[attributeID] = valueID
		}
		selectionKey := selectionKey(selections)
		if source.Type == "variable" && selectionKey == "" {
			selectionKey = "source:" + strconv.FormatInt(variation.ID, 10)
		}
		price, e := priceMinor(variation.Price)
		if e != nil {
			return 0, fmt.Errorf("variation %d: %w", variation.ID, e)
		}
		variantSKU := variation.SKU
		if variantSKU == "" {
			variantSKU = "wc-variant-" + strconv.FormatInt(variation.ID, 10)
		}
		variantSourceID := "wc:variation:" + strconv.FormatInt(variation.ID, 10)
		if source.Type == "simple" {
			variantSourceID = "wc:product:" + strconv.FormatInt(source.ID, 10)
			if variantSKU == sku {
				variantSKU = "wc-variant-" + strconv.FormatInt(source.ID, 10)
			}
		}
		var variantID int64
		err = tx.QueryRow(ctx, `INSERT INTO variants
			(product_id,source_id,sku,selection_key,price_minor,purchasable,sort_order)
			VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (product_id,source_id) DO UPDATE SET
			sku=EXCLUDED.sku, selection_key=EXCLUDED.selection_key,
			price_minor=EXCLUDED.price_minor, purchasable=EXCLUDED.purchasable,
			sort_order=EXCLUDED.sort_order RETURNING id`, productID, variantSourceID, variantSKU,
			selectionKey, price, variation.Purchasable && price != nil && status == "published", position).Scan(&variantID)
		if err != nil {
			return 0, err
		}
		if _, err = tx.Exec(ctx, "DELETE FROM variant_attribute_values WHERE variant_id=$1", variantID); err != nil {
			return 0, err
		}
		for attributeID, valueID := range selections {
			if _, err = tx.Exec(ctx, `INSERT INTO variant_attribute_values
				(variant_id,product_id,attribute_id,attribute_value_id) VALUES ($1,$2,$3,$4)`,
				variantID, productID, attributeID, valueID); err != nil {
				return 0, err
			}
		}
		if variation.Image.Src != "" {
			if _, err = tx.Exec(ctx, `INSERT INTO product_images (product_id,variant_id,url,alt,sort_order)
				VALUES ($1,$2,$3,$4,$5)`, productID, variantID, variation.Image.Src, variation.Image.Alt, position); err != nil {
				return 0, err
			}
		}
		seenVariants = append(seenVariants, variantSourceID)
	}
	_, err = tx.Exec(ctx, `DELETE FROM variants WHERE product_id=$1
		AND (source_id IS NULL OR NOT (source_id = ANY($2)))`, productID, seenVariants)
	if err != nil {
		return 0, err
	}
	for position, image := range source.Images {
		if image.Src == "" {
			continue
		}
		if _, err = tx.Exec(ctx, `INSERT INTO product_images (product_id,url,alt,sort_order)
			VALUES ($1,$2,$3,$4)`, productID, image.Src, image.Alt, position); err != nil {
			return 0, err
		}
	}
	return len(item.Variations), nil
}

func upsertAttribute(ctx context.Context, tx pgx.Tx, name, slug string, position int) (int64, error) {
	if slug == "" {
		slug = "name:" + strings.ToLower(strings.TrimSpace(name))
	}
	var id int64
	err := tx.QueryRow(ctx, `INSERT INTO attributes (slug,name,sort_order) VALUES ($1,$2,$3)
		ON CONFLICT (slug) DO UPDATE SET name=EXCLUDED.name, sort_order=EXCLUDED.sort_order RETURNING id`,
		slug, name, position).Scan(&id)
	return id, err
}

func upsertProductValue(ctx context.Context, tx pgx.Tx, productID, attributeID int64, value string, position int) (int64, error) {
	var id int64
	err := tx.QueryRow(ctx, `INSERT INTO attribute_values (attribute_id,value,label,sort_order)
		VALUES ($1,$2,$3,$4) ON CONFLICT (attribute_id,value) DO UPDATE SET
		label=EXCLUDED.label RETURNING id`, attributeID, value, value, position).Scan(&id)
	if err != nil {
		return 0, err
	}
	_, err = tx.Exec(ctx, `INSERT INTO product_attribute_values (product_id,attribute_id,attribute_value_id)
		VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, productID, attributeID, id)
	return id, err
}

func attributeKey(id int64, name string) string {
	if id != 0 {
		return "id:" + strconv.FormatInt(id, 10)
	}
	return "name:" + strings.ToLower(strings.TrimSpace(name))
}

func selectionKey(values map[int64]int64) string {
	keys := make([]int64, 0, len(values))
	for key := range values {
		keys = append(keys, key)
	}
	sort.Slice(keys, func(i, j int) bool { return keys[i] < keys[j] })
	parts := make([]string, 0, len(keys))
	for _, key := range keys {
		parts = append(parts, fmt.Sprintf("%d:%d", key, values[key]))
	}
	return strings.Join(parts, "|")
}

func priceMinor(value string) (*int64, error) {
	if value == "" {
		return nil, nil
	}
	parts := strings.Split(value, ".")
	if len(parts) > 2 || len(parts[0]) == 0 || (len(parts) == 2 && len(parts[1]) > 2) {
		return nil, fmt.Errorf("invalid price %q", value)
	}
	whole, err := strconv.ParseInt(parts[0], 10, 64)
	if err != nil || whole < 0 {
		return nil, fmt.Errorf("invalid price %q", value)
	}
	minor := whole * 100
	if len(parts) == 2 {
		fraction := parts[1] + strings.Repeat("0", 2-len(parts[1]))
		cents, e := strconv.ParseInt(fraction, 10, 64)
		if e != nil {
			return nil, fmt.Errorf("invalid price %q", value)
		}
		minor += cents
	}
	return &minor, nil
}

func wcID(id int64) string { return "wc:" + strconv.FormatInt(id, 10) }
