package catalog

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"
)

func (s Store) SourceProductID(ctx context.Context, id int64) (int64, error) {
	var sourceID *string
	err := s.DB.QueryRow(ctx, "SELECT source_id FROM products WHERE id=$1", id).Scan(&sourceID)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, ErrNotFound
	}
	if err != nil {
		return 0, err
	}
	if sourceID == nil || !strings.HasPrefix(*sourceID, "wc:") {
		return 0, fmt.Errorf("product has no WooCommerce source")
	}
	return strconv.ParseInt(strings.TrimPrefix(*sourceID, "wc:"), 10, 64)
}
