package postgres

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

type PasteDrafts struct {
	pool *pgxpool.Pool
}

func NewPasteDrafts(pool *pgxpool.Pool) *PasteDrafts {
	return &PasteDrafts{pool: pool}
}

func (r *PasteDrafts) SaveDraft(ctx context.Context, d domain.PasteDraft, ownerID string) error {
	output := map[string]any{}
	for k, f := range d.Fields {
		output[k] = map[string]any{"value": f.Value, "sourcePhrase": f.SourcePhrase, "missingReason": f.MissingReason}
	}
	_, err := Conn(ctx, r.pool).Exec(ctx, `
INSERT INTO paste_drafts (id, project_id, owner_id, input_redacted, output, model) VALUES ($1, $2, $3, $4, $5, $6)`,
		d.ID, d.ProjectID, ownerID, d.Redacted, output, d.Model)
	return err
}
