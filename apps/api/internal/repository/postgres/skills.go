package postgres

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const upsertSkill = `
WITH ins AS (
    INSERT INTO skills (name) VALUES ($1) ON CONFLICT (name) DO NOTHING RETURNING id
)
SELECT id FROM ins UNION ALL SELECT id FROM skills WHERE name = $1 LIMIT 1`

func skillID(ctx context.Context, q Querier, name string) (int64, error) {
	var id int64
	err := q.QueryRow(ctx, upsertSkill, name).Scan(&id)
	return id, err
}

type Reference struct {
	pool *pgxpool.Pool
}

func NewReference(pool *pgxpool.Pool) *Reference {
	return &Reference{pool: pool}
}

func (r *Reference) SuggestSkills(ctx context.Context, prefix string, limit int) ([]string, error) {
	rows, err := Conn(ctx, r.pool).Query(ctx, `
SELECT s.name::text FROM skills s
LEFT JOIN user_skills us ON us.skill_id = s.id
LEFT JOIN need_skills ns ON ns.skill_id = s.id
WHERE s.name ILIKE $1 || '%'
GROUP BY s.name
ORDER BY count(us.user_id) + count(ns.need_id) DESC, s.name
LIMIT $2`, escapeLike(prefix), limit)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

func (r *Reference) Programs(ctx context.Context) ([]string, error) {
	rows, err := Conn(ctx, r.pool).Query(ctx, `
SELECT program FROM (
    SELECT program FROM users WHERE program IS NOT NULL AND deleted_at IS NULL
    UNION SELECT program FROM projects WHERE program <> ''
) p ORDER BY program`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

func escapeLike(s string) string {
	out := make([]rune, 0, len(s))
	for _, r := range s {
		if r == '%' || r == '_' || r == '\\' {
			out = append(out, '\\')
		}
		out = append(out, r)
	}
	return string(out)
}
