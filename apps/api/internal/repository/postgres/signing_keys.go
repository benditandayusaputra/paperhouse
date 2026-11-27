package postgres

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

type SigningKeys struct {
	pool *pgxpool.Pool
}

func NewSigningKeys(pool *pgxpool.Pool) *SigningKeys {
	return &SigningKeys{pool: pool}
}

const insertSigningKey = `
INSERT INTO signing_keys (key_id, algorithm, public_key, fingerprint)
VALUES ($1, $2, $3, $4)
ON CONFLICT (key_id) DO NOTHING`

const listSigningKeys = `
SELECT key_id, algorithm, public_key, fingerprint, created_at, retired_at
FROM signing_keys
ORDER BY created_at, algorithm`

func (r *SigningKeys) EnsureKeys(ctx context.Context, keys []domain.SigningKey) error {
	q := Conn(ctx, r.pool)
	for _, k := range keys {
		if _, err := q.Exec(ctx, insertSigningKey, k.KeyID, k.Algorithm, k.PublicKey, k.Fingerprint); err != nil {
			return err
		}
	}
	return nil
}

func (r *SigningKeys) ListKeys(ctx context.Context) ([]domain.SigningKey, error) {
	rows, err := Conn(ctx, r.pool).Query(ctx, listSigningKeys)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.SigningKey, error) {
		var k domain.SigningKey
		err := row.Scan(&k.KeyID, &k.Algorithm, &k.PublicKey, &k.Fingerprint, &k.CreatedAt, &k.RetiredAt)
		return k, err
	})
}
