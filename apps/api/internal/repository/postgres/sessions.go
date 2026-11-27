package postgres

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

type Sessions struct {
	pool *pgxpool.Pool
}

func NewSessions(pool *pgxpool.Pool) *Sessions {
	return &Sessions{pool: pool}
}

func (r *Sessions) Create(ctx context.Context, s domain.Session) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
INSERT INTO sessions (id, user_id, family_id, refresh_hash, method, user_agent, ip_hash, expires_at)
VALUES ($1, $2, $3, $4, $5, NULLIF($6, ''), NULLIF($7, ''), $8)`,
		s.ID, s.UserID, s.FamilyID, s.RefreshHash, s.Method, s.UserAgent, s.IPHash, s.ExpiresAt)
	return err
}

func (r *Sessions) FindByHash(ctx context.Context, hash []byte) (domain.Session, error) {
	var s domain.Session
	err := Conn(ctx, r.pool).QueryRow(ctx, `
SELECT id, user_id, family_id, refresh_hash, method, expires_at, rotated_at, revoked_at
FROM sessions WHERE refresh_hash = $1`, hash).Scan(
		&s.ID, &s.UserID, &s.FamilyID, &s.RefreshHash, &s.Method, &s.ExpiresAt, &s.RotatedAt, &s.RevokedAt)
	return s, notFound(err)
}

func (r *Sessions) MarkRotated(ctx context.Context, id, replacedBy string, at time.Time) (bool, error) {
	tag, err := Conn(ctx, r.pool).Exec(ctx, `
UPDATE sessions SET rotated_at = $3, replaced_by = $2
WHERE id = $1 AND rotated_at IS NULL AND revoked_at IS NULL`, id, replacedBy, at)
	return tag.RowsAffected() == 1, err
}

func (r *Sessions) RevokeFamily(ctx context.Context, familyID string, at time.Time) error {
	_, err := Conn(ctx, r.pool).Exec(ctx,
		`UPDATE sessions SET revoked_at = $2 WHERE family_id = $1 AND revoked_at IS NULL`, familyID, at)
	return err
}

func (r *Sessions) RevokeAllForUser(ctx context.Context, userID string, at time.Time) error {
	_, err := Conn(ctx, r.pool).Exec(ctx,
		`UPDATE sessions SET revoked_at = $2 WHERE user_id = $1 AND revoked_at IS NULL`, userID, at)
	return err
}
