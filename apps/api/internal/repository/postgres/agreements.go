package postgres

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

type Agreements struct {
	pool *pgxpool.Pool
}

func NewAgreements(pool *pgxpool.Pool) *Agreements {
	return &Agreements{pool: pool}
}

const selectAgreement = `
SELECT g.id, g.code, g.application_id, g.project_id, g.owner_id, g.student_id, g.status,
       g.active_version_no, g.pending_version_no,
       p.slug, p.title, n.title,
       o.name, COALESCE(o.title, ''), s.name, COALESCE(s.program, ''), COALESCE(s.semester, 0)
FROM agreements g
JOIN projects p ON p.id = g.project_id
JOIN applications a ON a.id = g.application_id
JOIN needs n ON n.id = a.need_id
JOIN users o ON o.id = g.owner_id
JOIN users s ON s.id = g.student_id
WHERE `

func scanAgreement(row pgx.Row) (domain.Agreement, error) {
	var g domain.Agreement
	err := row.Scan(&g.ID, &g.Code, &g.ApplicationID, &g.ProjectID, &g.OwnerID, &g.StudentID, &g.Status,
		&g.ActiveVersionNo, &g.PendingVersionNo,
		&g.Project.Slug, &g.Project.Title, &g.NeedTitle,
		&g.Owner.Name, &g.Owner.Title, &g.Student.Name, &g.Student.Program, &g.Student.Semester)
	g.Project.ID = g.ProjectID
	g.Owner.ID = g.OwnerID
	g.Student.ID = g.StudentID
	return g, err
}

func (r *Agreements) list(ctx context.Context, where string, args ...any) ([]domain.Agreement, error) {
	rows, err := Conn(ctx, r.pool).Query(ctx, selectAgreement+where, args...)
	if err != nil {
		return nil, err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.Agreement, error) { return scanAgreement(row) })
	if err != nil {
		return nil, err
	}
	for i := range list {
		if list[i].Versions, err = r.versions(ctx, list[i].ID); err != nil {
			return nil, err
		}
	}
	return list, nil
}

func (r *Agreements) GetAgreement(ctx context.Context, id string) (domain.Agreement, error) {
	list, err := r.list(ctx, "g.id = $1", id)
	if err != nil {
		return domain.Agreement{}, err
	}
	if len(list) == 0 {
		return domain.Agreement{}, domain.ErrNotFound
	}
	return list[0], nil
}

func (r *Agreements) ListAgreements(ctx context.Context, userID string, asOwner bool) ([]domain.Agreement, error) {
	column := "g.student_id"
	if asOwner {
		column = "g.owner_id"
	}
	return r.list(ctx, column+" = $1 ORDER BY g.updated_at DESC, g.id", userID)
}

func (r *Agreements) LockAgreement(ctx context.Context, id string) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `SELECT 1 FROM agreements WHERE id = $1 FOR UPDATE`, id)
	return err
}

func (r *Agreements) versions(ctx context.Context, agreementID string) ([]domain.AgreementVersion, error) {
	rows, err := Conn(ctx, r.pool).Query(ctx, `
SELECT v.id, v.agreement_id, v.version_no, v.status, v.hours_per_week, v.start_date, v.end_date,
       v.recognition_ack, COALESCE(v.recognition_coauthor, ''), v.recognition_cert, v.created_by, v.created_at,
       v.sent_at, v.owner_approved_at, v.student_approved_at, COALESCE(v.change_note, ''), v.change_requested_at,
       COALESCE(v.canonical, ''), COALESCE(v.content_hash, ''), v.sig_ed25519, v.sig_mldsa,
       COALESCE(v.key_id_ed25519, ''), COALESCE(v.key_id_mldsa, ''), v.signed_at,
       COALESCE(ARRAY(SELECT r.credit_role || ':' || r.degree FROM agreement_version_roles r WHERE r.version_id = v.id), '{}')
FROM agreement_versions v WHERE v.agreement_id = $1 ORDER BY v.version_no DESC`, agreementID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.AgreementVersion, error) {
		var v domain.AgreementVersion
		var roles []string
		err := row.Scan(&v.ID, &v.AgreementID, &v.No, &v.Status, &v.HoursPerWeek, &v.StartDate, &v.EndDate,
			&v.Recognition.Acknowledgement, &v.Recognition.CoauthorCondition, &v.Recognition.Certificate, &v.CreatedBy, &v.CreatedAt,
			&v.SentAt, &v.OwnerApprovedAt, &v.StudentApprovedAt, &v.ChangeNote, &v.ChangeRequestedAt,
			&v.Canonical, &v.ContentHash, &v.SigEd25519, &v.SigMLDSA, &v.KeyIDEd25519, &v.KeyIDMLDSA, &v.SignedAt, &roles)
		for _, pair := range roles {
			for i := range pair {
				if pair[i] == ':' {
					v.Roles = append(v.Roles, domain.RoleDegree{Role: pair[:i], Degree: pair[i+1:]})
					break
				}
			}
		}
		normalized, _ := domain.NormalizeAgreementVersion(v)
		v.Roles = normalized.Roles
		return v, err
	})
}

func (r *Agreements) replaceRoles(ctx context.Context, q Querier, versionID string, roles []domain.RoleDegree) error {
	if _, err := q.Exec(ctx, `DELETE FROM agreement_version_roles WHERE version_id = $1`, versionID); err != nil {
		return err
	}
	for _, role := range roles {
		if _, err := q.Exec(ctx, `INSERT INTO agreement_version_roles (version_id, credit_role, degree) VALUES ($1, $2, $3)`,
			versionID, role.Role, role.Degree); err != nil {
			return err
		}
	}
	return nil
}

func (r *Agreements) CreateVersion(ctx context.Context, v domain.AgreementVersion) error {
	q := Conn(ctx, r.pool)
	_, err := q.Exec(ctx, `
INSERT INTO agreement_versions (id, agreement_id, version_no, status, hours_per_week, start_date, end_date,
                                recognition_ack, recognition_coauthor, recognition_cert, created_by, created_at)
VALUES ($1, $2, $3, 'draft', $4, $5, $6, $7, NULLIF($8, ''), $9, $10, $11)`,
		v.ID, v.AgreementID, v.No, v.HoursPerWeek, v.StartDate, v.EndDate,
		v.Recognition.Acknowledgement, v.Recognition.CoauthorCondition, v.Recognition.Certificate, v.CreatedBy, v.CreatedAt)
	if err != nil {
		return err
	}
	return r.replaceRoles(ctx, q, v.ID, v.Roles)
}

func (r *Agreements) UpdateDraft(ctx context.Context, v domain.AgreementVersion) (bool, error) {
	q := Conn(ctx, r.pool)
	tag, err := q.Exec(ctx, `
UPDATE agreement_versions SET hours_per_week = $2, start_date = $3, end_date = $4,
       recognition_ack = $5, recognition_coauthor = NULLIF($6, ''), recognition_cert = $7
WHERE id = $1 AND status = 'draft'`,
		v.ID, v.HoursPerWeek, v.StartDate, v.EndDate, v.Recognition.Acknowledgement, v.Recognition.CoauthorCondition, v.Recognition.Certificate)
	if err != nil || tag.RowsAffected() == 0 {
		return false, err
	}
	return true, r.replaceRoles(ctx, q, v.ID, v.Roles)
}

func (r *Agreements) MarkSent(ctx context.Context, versionID string, at time.Time) (bool, error) {
	tag, err := Conn(ctx, r.pool).Exec(ctx, `
UPDATE agreement_versions SET status = 'sent', sent_at = $2, owner_approved_at = $2
WHERE id = $1 AND status = 'draft'`, versionID, at)
	return tag.RowsAffected() == 1, err
}

func (r *Agreements) MarkApproved(ctx context.Context, v domain.AgreementVersion) (bool, error) {
	q := Conn(ctx, r.pool)
	tag, err := q.Exec(ctx, `
UPDATE agreement_versions SET status = 'approved', student_approved_at = $2, canonical = $3, content_hash = $4,
       sig_ed25519 = $5, sig_mldsa = $6, key_id_ed25519 = $7, key_id_mldsa = $8, signed_at = $9
WHERE id = $1 AND status = 'sent'`,
		v.ID, v.StudentApprovedAt, v.Canonical, v.ContentHash, v.SigEd25519, v.SigMLDSA, v.KeyIDEd25519, v.KeyIDMLDSA, v.SignedAt)
	if err != nil || tag.RowsAffected() != 1 {
		return false, err
	}
	_, err = q.Exec(ctx, `UPDATE agreement_versions SET status = 'superseded' WHERE agreement_id = $1 AND status = 'approved' AND id <> $2`,
		v.AgreementID, v.ID)
	return true, err
}

func (r *Agreements) MarkChangeRequested(ctx context.Context, versionID, note string, at time.Time) (bool, error) {
	tag, err := Conn(ctx, r.pool).Exec(ctx, `
UPDATE agreement_versions SET status = 'change_requested', change_note = $2, change_requested_at = $3
WHERE id = $1 AND status = 'sent'`, versionID, note, at)
	return tag.RowsAffected() == 1, err
}

func (r *Agreements) SetState(ctx context.Context, id, status string, active, pending *int) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
UPDATE agreements SET status = $2, active_version_no = $3, pending_version_no = $4, updated_at = now() WHERE id = $1`,
		id, status, active, pending)
	return err
}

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
