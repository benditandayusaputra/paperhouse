package postgres

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

type Consent struct {
	pool *pgxpool.Pool
}

func NewConsent(pool *pgxpool.Pool) *Consent {
	return &Consent{pool: pool}
}

const selectSession = `
SELECT s.id, s.need_id, s.project_id, s.slug, s.topic, COALESCE(s.place, ''), s.is_online, COALESCE(s.online_link, ''),
       s.starts_at, s.ends_at, s.slots, s.status, s.consent_version, s.consent_why, s.consent_record,
       s.consent_retention, s.consent_rights, s.retain_until, s.created_at,
       (SELECT count(*) FROM consents c WHERE c.session_id = s.id AND c.withdrawn_at IS NULL)::int
FROM informant_sessions s WHERE `

func scanSession(row pgx.Row) (domain.InformantSession, error) {
	var s domain.InformantSession
	err := row.Scan(&s.ID, &s.NeedID, &s.ProjectID, &s.Slug, &s.Topic, &s.Place, &s.IsOnline, &s.OnlineLink,
		&s.StartsAt, &s.EndsAt, &s.Slots, &s.Status, &s.Consent.Version, &s.Consent.Why, &s.Consent.Record,
		&s.Consent.Retention, &s.Consent.Rights, &s.RetainUntil, &s.CreatedAt, &s.ConsentedCount)
	return s, err
}

func (r *Consent) ListSessions(ctx context.Context, projectID string) ([]domain.InformantSession, error) {
	rows, err := Conn(ctx, r.pool).Query(ctx, selectSession+`s.project_id = $1 ORDER BY s.starts_at, s.id`, projectID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.InformantSession, error) { return scanSession(row) })
}

func (r *Consent) GetSession(ctx context.Context, id string) (domain.InformantSession, error) {
	s, err := scanSession(Conn(ctx, r.pool).QueryRow(ctx, selectSession+`s.id = $1`, id))
	return s, notFound(err)
}

func (r *Consent) SessionBySlug(ctx context.Context, slug string) (domain.InformantSession, error) {
	s, err := scanSession(Conn(ctx, r.pool).QueryRow(ctx, selectSession+`s.slug = $1`, slug))
	return s, notFound(err)
}

func (r *Consent) CreateSession(ctx context.Context, s domain.InformantSession) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
INSERT INTO informant_sessions (id, need_id, project_id, slug, topic, place, is_online, online_link, starts_at, ends_at,
                                slots, status, consent_version, consent_why, consent_record, consent_retention, consent_rights, retain_until)
VALUES ($1, $2, $3, $4, $5, NULLIF($6, ''), $7, NULLIF($8, ''), $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)`,
		s.ID, s.NeedID, s.ProjectID, s.Slug, s.Topic, s.Place, s.IsOnline, s.OnlineLink, s.StartsAt, s.EndsAt,
		s.Slots, s.Status, s.Consent.Version, s.Consent.Why, s.Consent.Record, s.Consent.Retention, s.Consent.Rights, s.RetainUntil)
	return err
}

func (r *Consent) UpdateSession(ctx context.Context, s domain.InformantSession) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
UPDATE informant_sessions SET topic = $2, place = NULLIF($3, ''), is_online = $4, online_link = NULLIF($5, ''),
       starts_at = $6, ends_at = $7, slots = $8, status = $9, consent_version = $10, consent_why = $11,
       consent_record = $12, consent_retention = $13, consent_rights = $14, retain_until = $15
WHERE id = $1`,
		s.ID, s.Topic, s.Place, s.IsOnline, s.OnlineLink, s.StartsAt, s.EndsAt, s.Slots, s.Status,
		s.Consent.Version, s.Consent.Why, s.Consent.Record, s.Consent.Retention, s.Consent.Rights, s.RetainUntil)
	return err
}

func (r *Consent) LockProject(ctx context.Context, projectID string) error {
	var id string
	return notFound(Conn(ctx, r.pool).QueryRow(ctx, `SELECT id::text FROM projects WHERE id = $1 FOR UPDATE`, projectID).Scan(&id))
}

func (r *Consent) NextConsentNumber(ctx context.Context, projectID string) (int, error) {
	var n int
	err := Conn(ctx, r.pool).QueryRow(ctx, `
SELECT COALESCE(max(substring(code FROM 5)::int), 0) + 1 FROM consents WHERE project_id = $1`, projectID).Scan(&n)
	return n, err
}

func (r *Consent) CreateConsent(ctx context.Context, c domain.Consent) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
INSERT INTO consents (id, session_id, project_id, code, consent_version, agreed_at, receipt_token_hash)
VALUES ($1, $2, $3, $4, $5, $6, $7)`, c.ID, c.SessionID, c.ProjectID, c.Code, c.ConsentVersion, c.AgreedAt, c.TokenHash)
	return err
}

const selectConsent = `
SELECT c.id, c.session_id, c.project_id, c.code, c.consent_version, c.agreed_at, c.withdrawn_at, c.delete_by,
       s.topic, COALESCE(s.place, ''), s.is_online, COALESCE(s.online_link, ''), s.starts_at, s.ends_at
FROM consents c JOIN informant_sessions s ON s.id = c.session_id WHERE `

func scanConsent(row pgx.Row) (domain.Consent, error) {
	var c domain.Consent
	err := row.Scan(&c.ID, &c.SessionID, &c.ProjectID, &c.Code, &c.ConsentVersion, &c.AgreedAt, &c.WithdrawnAt, &c.DeleteBy,
		&c.Session.Topic, &c.Session.Place, &c.Session.IsOnline, &c.Session.OnlineLink, &c.Session.StartsAt, &c.Session.EndsAt)
	return c, err
}

func (r *Consent) ConsentByTokenHash(ctx context.Context, hash []byte) (domain.Consent, error) {
	c, err := scanConsent(Conn(ctx, r.pool).QueryRow(ctx, selectConsent+`c.receipt_token_hash = $1`, hash))
	return c, notFound(err)
}

func (r *Consent) WithdrawConsent(ctx context.Context, id string, at, deleteBy time.Time) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
UPDATE consents SET withdrawn_at = $2, delete_by = $3 WHERE id = $1 AND withdrawn_at IS NULL`, id, at, deleteBy)
	return err
}

func (r *Consent) ListConsents(ctx context.Context, projectID, status string) ([]domain.Consent, error) {
	rows, err := Conn(ctx, r.pool).Query(ctx, selectConsent+`c.project_id = $1
  AND ($2::text = '' OR ($2::text = 'withdrawn') = (c.withdrawn_at IS NOT NULL))
ORDER BY substring(c.code FROM 5)::int`, projectID, status)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.Consent, error) { return scanConsent(row) })
}
