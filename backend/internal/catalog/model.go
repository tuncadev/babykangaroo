package catalog

import "time"

type ProductType string

const (
	SimpleProduct   ProductType = "simple"
	VariableProduct ProductType = "variable"
)

type ProductStatus string

const (
	DraftProduct     ProductStatus = "draft"
	PublishedProduct ProductStatus = "published"
	ArchivedProduct  ProductStatus = "archived"
)

type Product struct {
	ID              int64
	SourceID        *string
	SKU             string
	Slug            string
	Name            string
	Type            ProductType
	Status          ProductStatus
	Excerpt         string
	DescriptionHTML string
	Currency        string
	CreatedAt       time.Time
	UpdatedAt       time.Time
}

type Category struct {
	ID          int64
	SourceID    *string
	ParentID    *int64
	Slug        string
	Name        string
	Description string
	ImageURL    string
	SortOrder   int
}

type Attribute struct {
	ID        int64
	Slug      string
	Name      string
	SortOrder int
}

type AttributeValue struct {
	ID          int64
	AttributeID int64
	Value       string
	Label       string
	SortOrder   int
}

type Variant struct {
	ID           int64
	ProductID    int64
	SourceID     *string
	SKU          string
	SupplierSKU  *string
	SelectionKey string
	// Prices use the parent product's currency and its minor units.
	// Nil means pricing has not been verified.
	PriceMinor   *int64
	CostMinor    *int64
	Purchasable  bool
	SortOrder    int
}

type ProductCategory struct {
	ProductID  int64
	CategoryID int64
	IsPrimary  bool
}

type ProductAttributeValue struct {
	ProductID        int64
	AttributeID      int64
	AttributeValueID int64
}

type VariantAttributeValue struct {
	VariantID        int64
	ProductID        int64
	AttributeID      int64
	AttributeValueID int64
}

// Stock is absent when live inventory has not been established for a variant.
// Available units are OnHand minus Reserved.
type Stock struct {
	VariantID int64
	OnHand    int64
	Reserved  int64
	Threshold int64
	UpdatedAt time.Time
}

type Image struct {
	ID        int64
	ProductID int64
	VariantID *int64
	URL       string
	Alt       string
	SortOrder int
}

type RelatedProduct struct {
	ProductID        int64
	RelatedProductID int64
	SortOrder        int
}
