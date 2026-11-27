package postgres

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

type Notifications struct {
	pool *pgxpool.Pool
}

func NewNotifications(pool *pgxpool.Pool) *Notifications {
	return &Notifications{pool: pool}
}

func (r *Notifications) Notify(ctx context.Context, n domain.Notification) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
INSERT INTO notifications (id, user_id, kind, tone, title, body, link) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
		n.ID, n.UserID, n.Kind, n.Tone, n.Title, n.Body, n.Link)
	return err
}

func (r *Notifications) NotifyOnce(ctx context.Context, n domain.Notification) (bool, error) {
	tag, err := Conn(ctx, r.pool).Exec(ctx, `
INSERT INTO notifications (id, user_id, kind, tone, title, body, link)
SELECT $1, $2, $3, $4, $5, $6, $7
WHERE NOT EXISTS (SELECT 1 FROM notifications WHERE user_id = $2 AND kind = $3 AND title = $5 AND body = $6)`,
		n.ID, n.UserID, n.Kind, n.Tone, n.Title, n.Body, n.Link)
	return tag.RowsAffected() == 1, err
}

func (r *Notifications) ListNotifications(ctx context.Context, userID string, limit, offset int) ([]domain.Notification, int, int, error) {
	q := Conn(ctx, r.pool)
	var total, unread int
	if err := q.QueryRow(ctx, `SELECT count(*), count(*) FILTER (WHERE read_at IS NULL) FROM notifications WHERE user_id = $1`, userID).Scan(&total, &unread); err != nil {
		return nil, 0, 0, err
	}
	rows, err := q.Query(ctx, `
SELECT id, user_id, kind, tone, title, body, link, read_at, created_at FROM notifications
WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`, userID, limit, offset)
	if err != nil {
		return nil, 0, 0, err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.Notification, error) {
		var n domain.Notification
		err := row.Scan(&n.ID, &n.UserID, &n.Kind, &n.Tone, &n.Title, &n.Body, &n.Link, &n.ReadAt, &n.CreatedAt)
		return n, err
	})
	return list, total, unread, err
}

func (r *Notifications) MarkRead(ctx context.Context, userID string, ids []string, all bool, at time.Time) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
UPDATE notifications SET read_at = $4 WHERE user_id = $1 AND read_at IS NULL AND ($3 OR id = ANY($2::uuid[]))`,
		userID, ids, all, at)
	return err
}

func (r *Notifications) WithJobLock(ctx context.Context, key int64, fn func(ctx context.Context) error) (bool, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx)
	var locked bool
	if err := tx.QueryRow(ctx, `SELECT pg_try_advisory_xact_lock($1)`, key).Scan(&locked); err != nil || !locked {
		return false, err
	}
	if err := fn(ctx); err != nil {
		return true, err
	}
	return true, tx.Commit(ctx)
}
