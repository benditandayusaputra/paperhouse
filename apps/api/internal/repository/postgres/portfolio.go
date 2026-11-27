package postgres

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

type Portfolios struct {
	pool *pgxpool.Pool
}

func NewPortfolios(pool *pgxpool.Pool) *Portfolios {
	return &Portfolios{pool: pool}
}

func (r *Portfolios) EnsurePortfolio(ctx context.Context, id, studentID string) (string, error) {
	q := Conn(ctx, r.pool)
	if _, err := q.Exec(ctx, `INSERT INTO portfolios (id, student_id) VALUES ($1, $2) ON CONFLICT (student_id) DO NOTHING`, id, studentID); err != nil {
		return "", err
	}
	var pid string
	err := q.QueryRow(ctx, `SELECT id FROM portfolios WHERE student_id = $1`, studentID).Scan(&pid)
	return pid, err
}

func (r *Portfolios) PublicEntryIDs(ctx context.Context, portfolioID string) ([]string, error) {
	rows, err := Conn(ctx, r.pool).Query(ctx, `SELECT entry_id::text FROM portfolio_public_entries WHERE portfolio_id = $1`, portfolioID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

func (r *Portfolios) ReplacePublicEntries(ctx context.Context, portfolioID string, entryIDs []string) error {
	q := Conn(ctx, r.pool)
	if _, err := q.Exec(ctx, `DELETE FROM portfolio_public_entries WHERE portfolio_id = $1`, portfolioID); err != nil {
		return err
	}
	_, err := q.Exec(ctx, `INSERT INTO portfolio_public_entries (portfolio_id, entry_id) SELECT $1, unnest($2::uuid[])`, portfolioID, entryIDs)
	return err
}

const selectLink = `
SELECT l.id, l.portfolio_id, p.student_id, l.slug, l.status, l.created_at, l.revoked_at
FROM portfolio_links l JOIN portfolios p ON p.id = l.portfolio_id WHERE `

func (r *Portfolios) link(ctx context.Context, where string, args ...any) (*domain.PortfolioLink, error) {
	var l domain.PortfolioLink
	err := Conn(ctx, r.pool).QueryRow(ctx, selectLink+where, args...).Scan(
		&l.ID, &l.PortfolioID, &l.StudentID, &l.Slug, &l.Status, &l.CreatedAt, &l.RevokedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return &l, err
}

func (r *Portfolios) LatestLink(ctx context.Context, portfolioID string) (*domain.PortfolioLink, error) {
	return r.link(ctx, "l.portfolio_id = $1 ORDER BY (l.status = 'active') DESC, l.created_at DESC LIMIT 1", portfolioID)
}

func (r *Portfolios) LinkBySlug(ctx context.Context, slug string) (*domain.PortfolioLink, error) {
	return r.link(ctx, "l.slug = $1", slug)
}

func (r *Portfolios) CreateLink(ctx context.Context, l domain.PortfolioLink) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
INSERT INTO portfolio_links (id, portfolio_id, slug, status, created_at) VALUES ($1, $2, $3, 'active', $4)`,
		l.ID, l.PortfolioID, l.Slug, l.CreatedAt)
	return err
}

func (r *Portfolios) RevokeLink(ctx context.Context, id string, at time.Time) (bool, error) {
	tag, err := Conn(ctx, r.pool).Exec(ctx, `UPDATE portfolio_links SET status = 'revoked', revoked_at = $2 WHERE id = $1 AND status = 'active'`, id, at)
	return tag.RowsAffected() == 1, err
}

func (r *Portfolios) InsertSnapshot(ctx context.Context, s domain.Snapshot) error {
	q := Conn(ctx, r.pool)
	if _, err := q.Exec(ctx, `UPDATE portfolio_snapshots SET superseded_at = $2 WHERE link_id = $1 AND superseded_at IS NULL`, s.LinkID, s.SignedAt); err != nil {
		return err
	}
	_, err := q.Exec(ctx, `
INSERT INTO portfolio_snapshots (id, link_id, canonical, content_hash, sig_ed25519, sig_mldsa, key_id_ed25519, key_id_mldsa,
                                 entry_count, total_minutes, signed_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
		s.ID, s.LinkID, s.Canonical, s.ContentHash, s.SigEd25519, s.SigMLDSA, s.KeyIDEd25519, s.KeyIDMLDSA,
		s.EntryCount, s.TotalMinutes, s.SignedAt)
	return err
}

func (r *Portfolios) LatestSnapshot(ctx context.Context, linkID string) (*domain.Snapshot, error) {
	var s domain.Snapshot
	err := Conn(ctx, r.pool).QueryRow(ctx, `
SELECT id, link_id, canonical, content_hash, sig_ed25519, sig_mldsa, key_id_ed25519, key_id_mldsa, entry_count, total_minutes, signed_at
FROM portfolio_snapshots WHERE link_id = $1 ORDER BY superseded_at IS NULL DESC, signed_at DESC LIMIT 1`, linkID).Scan(
		&s.ID, &s.LinkID, &s.Canonical, &s.ContentHash, &s.SigEd25519, &s.SigMLDSA, &s.KeyIDEd25519, &s.KeyIDMLDSA,
		&s.EntryCount, &s.TotalMinutes, &s.SignedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return &s, err
}
