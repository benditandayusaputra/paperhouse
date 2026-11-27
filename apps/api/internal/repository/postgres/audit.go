package postgres

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

type Audit struct {
	pool *pgxpool.Pool
}

func NewAudit(pool *pgxpool.Pool) *Audit {
	return &Audit{pool: pool}
}

func (r *Audit) Append(ctx context.Context, e domain.AuditEvent) error {
	meta := e.Meta
	if meta == nil {
		meta = map[string]any{}
	}
	_, err := Conn(ctx, r.pool).Exec(ctx, `
INSERT INTO audit_events (actor_id, actor_label, action, subject_type, subject_id, subject_label, hash, meta)
VALUES (NULLIF($1, '')::uuid, $2, $3, $4, $5, $6, NULLIF($7, ''), $8)`,
		e.ActorID, e.ActorLabel, e.Action, e.SubjectType, e.SubjectID, e.SubjectLabel, e.Hash, meta)
	return err
}
