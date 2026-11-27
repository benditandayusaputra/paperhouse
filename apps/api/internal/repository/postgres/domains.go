package postgres

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Domains struct {
	pool *pgxpool.Pool
}

func NewDomains(pool *pgxpool.Pool) *Domains {
	return &Domains{pool: pool}
}

func (r *Domains) IsAllowed(ctx context.Context, domain string) (bool, error) {
	var ok bool
	err := Conn(ctx, r.pool).QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM campus_domains WHERE domain = $1)`, domain).Scan(&ok)
	return ok, err
}

func (r *Domains) ListDomains(ctx context.Context) ([]string, error) {
	rows, err := Conn(ctx, r.pool).Query(ctx, `SELECT domain::text FROM campus_domains ORDER BY domain`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

func (r *Domains) CountBlocked(ctx context.Context, domain string, day time.Time) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
INSERT INTO blocked_signins (domain, day, count) VALUES ($1, $2, 1)
ON CONFLICT (domain, day) DO UPDATE SET count = blocked_signins.count + 1`, domain, day)
	return err
}
