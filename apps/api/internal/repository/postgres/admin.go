package postgres

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
)

type Admin struct {
	pool *pgxpool.Pool
}

func NewAdmin(pool *pgxpool.Pool) *Admin {
	return &Admin{pool: pool}
}

const selectCampusDomains = `
SELECT d.domain::text, d.audience, COALESCE(a.name, ''), d.created_at,
       (SELECT count(*) FROM users u WHERE u.email_domain = d.domain AND u.deleted_at IS NULL)
FROM campus_domains d LEFT JOIN users a ON a.id = d.added_by`

func scanCampusDomain(row pgx.CollectableRow) (domain.CampusDomain, error) {
	var d domain.CampusDomain
	err := row.Scan(&d.Domain, &d.Audience, &d.AddedBy, &d.CreatedAt, &d.UserCount)
	return d, err
}

func (r *Admin) ListCampusDomains(ctx context.Context) ([]domain.CampusDomain, error) {
	rows, err := Conn(ctx, r.pool).Query(ctx, selectCampusDomains+` ORDER BY d.domain`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, scanCampusDomain)
}

func (r *Admin) AddCampusDomain(ctx context.Context, d domain.CampusDomain, addedBy string) (bool, error) {
	tag, err := Conn(ctx, r.pool).Exec(ctx, `
INSERT INTO campus_domains (domain, audience, added_by) VALUES ($1, $2, $3) ON CONFLICT (domain) DO NOTHING`,
		d.Domain, d.Audience, addedBy)
	return tag.RowsAffected() == 1, err
}

func (r *Admin) RemoveCampusDomain(ctx context.Context, name string) (domain.CampusDomain, error) {
	q := Conn(ctx, r.pool)
	rows, err := q.Query(ctx, selectCampusDomains+` WHERE d.domain = $1 FOR UPDATE OF d`, name)
	if err != nil {
		return domain.CampusDomain{}, err
	}
	d, err := pgx.CollectExactlyOneRow(rows, scanCampusDomain)
	if err != nil {
		return domain.CampusDomain{}, notFound(err)
	}
	_, err = q.Exec(ctx, `DELETE FROM campus_domains WHERE domain = $1`, name)
	return d, err
}

func (r *Admin) BlockedSignins(ctx context.Context, since time.Time) ([]domain.BlockedDomain, error) {
	rows, err := Conn(ctx, r.pool).Query(ctx, `
SELECT domain::text, sum(count)::int, max(day) FROM blocked_signins
WHERE day >= $1 GROUP BY domain ORDER BY sum(count) DESC, domain`, since)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.BlockedDomain, error) {
		var b domain.BlockedDomain
		err := row.Scan(&b.Domain, &b.Attempts, &b.LastDay)
		return b, err
	})
}

func likePattern(s string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(s)
}

func (r *Admin) ListUsers(ctx context.Context, query string, limit, offset int) ([]domain.AdminUser, int, error) {
	q := Conn(ctx, r.pool)
	const where = `u.deleted_at IS NULL AND ($1::text = '' OR u.name ILIKE '%' || $1::text || '%' OR u.email::text ILIKE '%' || $1::text || '%')`
	pattern := likePattern(query)
	var total int
	if err := q.QueryRow(ctx, `SELECT count(*) FROM users u WHERE `+where, pattern).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := q.Query(ctx, `
SELECT u.id, u.name, u.email, u.is_student, u.is_owner, u.is_admin,
       EXISTS (SELECT 1 FROM deletion_requests dr WHERE dr.user_id = u.id AND dr.status = 'requested'),
       u.created_at, COALESCE(u.avatar_file_id::text, '')
FROM users u WHERE `+where+` ORDER BY u.name, u.id LIMIT $2 OFFSET $3`, pattern, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.AdminUser, error) {
		var u domain.AdminUser
		err := row.Scan(&u.ID, &u.Name, &u.Email, &u.Caps.Student, &u.Caps.Owner, &u.Caps.Admin, &u.DeletionRequested, &u.CreatedAt, &u.AvatarFileID)
		return u, err
	})
	return list, total, err
}

func auditWhere(f domain.AuditFilter) (string, []any) {
	conds := []string{"TRUE"}
	var args []any
	add := func(cond string, arg any) {
		args = append(args, arg)
		conds = append(conds, fmt.Sprintf(cond, len(args)))
	}
	if len(f.Actions) > 0 {
		add("action = ANY($%d::text[])", f.Actions)
	}
	if f.ActorID != "" {
		add("actor_id = $%d::uuid", f.ActorID)
	}
	if f.From != nil {
		add("at >= $%d", time.Date(f.From.Year(), f.From.Month(), f.From.Day(), 0, 0, 0, 0, clock.WIB))
	}
	if f.To != nil {
		add("at < $%d", time.Date(f.To.Year(), f.To.Month(), f.To.Day()+1, 0, 0, 0, 0, clock.WIB))
	}
	if f.Query != "" {
		add("(subject_label ILIKE '%%' || $%[1]d || '%%' OR subject_id ILIKE $%[1]d || '%%' OR hash ILIKE $%[1]d || '%%')", likePattern(f.Query))
	}
	return strings.Join(conds, " AND "), args
}

const selectAudit = `SELECT id, at, COALESCE(actor_id::text, ''), actor_label, action, subject_type, subject_id, subject_label, COALESCE(hash, '') FROM audit_events WHERE `

func scanAudit(row pgx.CollectableRow) (domain.AuditRecord, error) {
	var a domain.AuditRecord
	err := row.Scan(&a.ID, &a.At, &a.ActorID, &a.ActorLabel, &a.Action, &a.SubjectType, &a.SubjectID, &a.SubjectLabel, &a.Hash)
	return a, err
}

func (r *Admin) ListAudit(ctx context.Context, f domain.AuditFilter, limit, offset int) ([]domain.AuditRecord, int, error) {
	q := Conn(ctx, r.pool)
	where, args := auditWhere(f)
	var total int
	if err := q.QueryRow(ctx, `SELECT count(*) FROM audit_events WHERE `+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	n := len(args)
	rows, err := q.Query(ctx, selectAudit+where+fmt.Sprintf(` ORDER BY at DESC, id DESC LIMIT $%d OFFSET $%d`, n+1, n+2), append(args, limit, offset)...)
	if err != nil {
		return nil, 0, err
	}
	list, err := pgx.CollectRows(rows, scanAudit)
	return list, total, err
}

func (r *Admin) EachAudit(ctx context.Context, f domain.AuditFilter, fn func(domain.AuditRecord) error) error {
	where, args := auditWhere(f)
	rows, err := Conn(ctx, r.pool).Query(ctx, selectAudit+where+` ORDER BY at DESC, id DESC`, args...)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		a, err := scanAudit(rows)
		if err != nil {
			return err
		}
		if err := fn(a); err != nil {
			return err
		}
	}
	return rows.Err()
}
