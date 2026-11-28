package postgres

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

type Applications struct {
	pool     *pgxpool.Pool
	projects *Projects
}

func NewApplications(pool *pgxpool.Pool) *Applications {
	return &Applications{pool: pool, projects: NewProjects(pool)}
}

const exploreCandidates = `
SELECT n.id FROM needs n JOIN projects p ON p.id = n.project_id
WHERE p.status = 'open' AND n.status = 'open'
  AND (n.type <> 'assistant' OR n.apply_by >= $1)
  AND (cardinality($2::text[]) = 0 OR n.type = ANY($2))
  AND ($3 = '' OR n.title ILIKE '%' || $3 || '%' OR p.title ILIKE '%' || $3 || '%' OR p.abstract ILIKE '%' || $3 || '%'
       OR EXISTS (SELECT 1 FROM users u WHERE u.id = p.owner_id AND u.name ILIKE '%' || $3 || '%')
       OR EXISTS (SELECT 1 FROM need_skills ns JOIN skills s ON s.id = ns.skill_id WHERE ns.need_id = n.id AND s.name ILIKE '%' || $3 || '%'))
  AND ($4 = '' OR EXISTS (SELECT 1 FROM need_skills ns JOIN skills s ON s.id = ns.skill_id WHERE ns.need_id = n.id AND s.name = $4))
  AND ($5 = 0 OR n.hours_per_week IS NULL OR n.hours_per_week <= $5)
  AND ($6 = 0 OR n.duration_weeks IS NULL OR n.duration_weeks <= $6)
  AND ($7 = '' OR p.faculty = $7)
  AND ($8 = '' OR n.work_mode IS NULL OR n.work_mode = $8 OR n.work_mode = 'both')
ORDER BY n.created_at DESC
LIMIT 500`

func (r *Applications) ExploreNeedIDs(ctx context.Context, f domain.ExploreFilter, today time.Time) ([]string, error) {
	types := f.Types
	if types == nil {
		types = []string{}
	}
	rows, err := Conn(ctx, r.pool).Query(ctx, exploreCandidates,
		today, types, escapeLike(f.Query), f.Skill, f.MaxHours, f.MaxWeeks, f.Faculty, f.WorkMode)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

func (r *Applications) NeedCards(ctx context.Context, needIDs []string, studentID string) ([]domain.NeedCard, error) {
	if len(needIDs) == 0 {
		return nil, nil
	}
	needs, err := r.projects.needs(ctx, "n.id = ANY($1)", needIDs)
	if err != nil {
		return nil, err
	}
	projectIDs := make([]string, len(needs))
	for i, n := range needs {
		projectIDs[i] = n.ProjectID
	}
	rows, err := Conn(ctx, r.pool).Query(ctx, `
SELECT p.id, p.slug, p.title, p.program, p.faculty, p.status, o.id, o.name, COALESCE(o.title, ''), COALESCE(o.campus, ''),
       COALESCE(p.cover_file_id::text, '')
FROM projects p JOIN users o ON o.id = p.owner_id WHERE p.id = ANY($1)`, projectIDs)
	if err != nil {
		return nil, err
	}
	projects := map[string]domain.Project{}
	_, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (struct{}, error) {
		var p domain.Project
		err := row.Scan(&p.ID, &p.Slug, &p.Title, &p.Program, &p.Faculty, &p.Status, &p.Owner.ID, &p.Owner.Name, &p.Owner.Title, &p.Owner.Campus, &p.CoverFileID)
		p.OwnerID = p.Owner.ID
		projects[p.ID] = p
		return struct{}{}, err
	})
	if err != nil {
		return nil, err
	}
	mine := map[string]*domain.Application{}
	if studentID != "" {
		rows, err := Conn(ctx, r.pool).Query(ctx, `
SELECT DISTINCT ON (need_id) need_id, id, status, submitted_at
FROM applications WHERE student_id = $1 AND need_id = ANY($2)
ORDER BY need_id, submitted_at DESC`, studentID, needIDs)
		if err != nil {
			return nil, err
		}
		_, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (struct{}, error) {
			var a domain.Application
			err := row.Scan(&a.NeedID, &a.ID, &a.Status, &a.SubmittedAt)
			mine[a.NeedID] = &a
			return struct{}{}, err
		})
		if err != nil {
			return nil, err
		}
	}
	cards := make([]domain.NeedCard, len(needs))
	for i, n := range needs {
		cards[i] = domain.NeedCard{Need: n, Project: projects[n.ProjectID], MyApplication: mine[n.ID]}
	}
	return cards, nil
}

func (r *Applications) LockNeed(ctx context.Context, needID string) (domain.Need, error) {
	if _, err := Conn(ctx, r.pool).Exec(ctx, `SELECT 1 FROM needs WHERE id = $1 FOR UPDATE`, needID); err != nil {
		return domain.Need{}, err
	}
	return r.projects.GetNeed(ctx, needID)
}

func (r *Applications) CreateApplication(ctx context.Context, a domain.Application) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
INSERT INTO applications (id, need_id, student_id, status, motivation, hours_per_week, available_from, preferred_days,
                          cv_file_id, share_profile, match_percent, submitted_at, updated_at)
VALUES ($1, $2, $3, 'submitted', $4, $5, $6, $7, NULLIF($8, '')::uuid, $9, $10, $11, $11)`,
		a.ID, a.NeedID, a.StudentID, a.Motivation, a.HoursPerWeek, a.AvailableFrom, a.PreferredDays,
		a.CVFileID, a.ShareProfile, a.MatchPercent, a.SubmittedAt)
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" {
		return domain.ErrAlreadyApplied
	}
	return err
}

const selectApplication = `
SELECT a.id, a.need_id, a.student_id, a.status, a.motivation, a.hours_per_week, a.available_from, a.preferred_days,
       COALESCE(a.cv_file_id::text, ''), a.share_profile, a.match_percent, a.submitted_at, a.shortlisted_at,
       a.decided_at, a.withdrawn_at, COALESCE(g.id::text, ''), COALESCE(a.decline_reason, ''),
       s.name, s.email, COALESCE(s.program, ''), COALESCE(s.semester, 0),
       COALESCE(ARRAY(SELECT k.name::text FROM user_skills us JOIN skills k ON k.id = us.skill_id
                      WHERE us.user_id = s.id ORDER BY us.position), '{}'),
       p.id, p.slug, p.title, p.program, p.owner_id, o.name, COALESCE(o.title, '')
FROM applications a
JOIN users s ON s.id = a.student_id
JOIN needs n ON n.id = a.need_id
JOIN projects p ON p.id = n.project_id
JOIN users o ON o.id = p.owner_id
LEFT JOIN agreements g ON g.application_id = a.id
WHERE `

func scanApplication(row pgx.Row) (domain.Application, error) {
	var a domain.Application
	err := row.Scan(&a.ID, &a.NeedID, &a.StudentID, &a.Status, &a.Motivation, &a.HoursPerWeek, &a.AvailableFrom, &a.PreferredDays,
		&a.CVFileID, &a.ShareProfile, &a.MatchPercent, &a.SubmittedAt, &a.ShortlistedAt,
		&a.DecidedAt, &a.WithdrawnAt, &a.AgreementID, &a.DeclineReason,
		&a.Student.Name, &a.Email, &a.Student.Program, &a.Student.Semester, &a.Skills,
		&a.Project.ID, &a.Project.Slug, &a.Project.Title, &a.Project.Program, &a.Project.OwnerID,
		&a.Project.Owner.Name, &a.Project.Owner.Title)
	a.Student.ID = a.StudentID
	a.Project.Owner.ID = a.Project.OwnerID
	return a, err
}

func (r *Applications) list(ctx context.Context, where string, args ...any) ([]domain.Application, error) {
	rows, err := Conn(ctx, r.pool).Query(ctx, selectApplication+where, args...)
	if err != nil {
		return nil, err
	}
	apps, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.Application, error) { return scanApplication(row) })
	if err != nil {
		return nil, err
	}
	return apps, r.attachNeeds(ctx, apps)
}

func (r *Applications) attachNeeds(ctx context.Context, apps []domain.Application) error {
	if len(apps) == 0 {
		return nil
	}
	ids := make([]string, len(apps))
	for i, a := range apps {
		ids[i] = a.NeedID
	}
	needs, err := r.projects.needs(ctx, "n.id = ANY($1)", ids)
	if err != nil {
		return err
	}
	byID := map[string]domain.Need{}
	for _, n := range needs {
		byID[n.ID] = n
	}
	for i := range apps {
		apps[i].Need = byID[apps[i].NeedID]
	}
	return nil
}

func (r *Applications) GetApplication(ctx context.Context, id string) (domain.Application, error) {
	apps, err := r.list(ctx, "a.id = $1", id)
	if err != nil {
		return domain.Application{}, err
	}
	if len(apps) == 0 {
		return domain.Application{}, domain.ErrNotFound
	}
	a := apps[0]
	if a.CVFileID != "" {
		f, err := NewFiles(r.pool).GetFile(ctx, a.CVFileID)
		if err == nil {
			a.CV = &f
		}
	}
	return a, nil
}

func (r *Applications) ListStudentApplications(ctx context.Context, studentID string) ([]domain.Application, error) {
	return r.list(ctx, "a.student_id = $1 ORDER BY a.submitted_at DESC", studentID)
}

func (r *Applications) ListApplicants(ctx context.Context, needID, status string) ([]domain.Application, error) {
	return r.list(ctx, "a.need_id = $1 AND ($2 = '' OR a.status = $2) AND a.status <> 'withdrawn' ORDER BY a.match_percent DESC, a.submitted_at", needID, status)
}

func (r *Applications) UpdateApplicationStatus(ctx context.Context, id, from, to string, at time.Time) (bool, error) {
	column := map[string]string{
		domain.AppShortlisted: "shortlisted_at",
		domain.AppAccepted:    "decided_at",
		domain.AppDeclined:    "decided_at",
		domain.AppWithdrawn:   "withdrawn_at",
	}[to]
	if column == "" {
		return false, fmt.Errorf("unknown application status %q", to)
	}
	tag, err := Conn(ctx, r.pool).Exec(ctx,
		`UPDATE applications SET status = $3, `+column+` = $4, updated_at = $4 WHERE id = $1 AND status = $2`, id, from, to, at)
	return tag.RowsAffected() == 1, err
}

func (r *Applications) SetDeclineReason(ctx context.Context, id, reason string) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `UPDATE applications SET decline_reason = $2 WHERE id = $1`, id, reason)
	return err
}

func (r *Applications) SetNeedStatus(ctx context.Context, needID, status string) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `UPDATE needs SET status = $2, updated_at = now() WHERE id = $1`, needID, status)
	return err
}

func (r *Applications) CreateAgreementDraft(ctx context.Context, d domain.NewAgreement) error {
	q := Conn(ctx, r.pool)
	_, err := q.Exec(ctx, `
INSERT INTO agreements (id, code, application_id, project_id, owner_id, student_id, status, pending_version_no)
VALUES ($1, 'PH-AGR-' || lpad(nextval('agreement_code_seq')::text, 4, '0'), $2, $3, $4, $5, 'draft', 1)`,
		d.ID, d.ApplicationID, d.ProjectID, d.OwnerID, d.StudentID)
	if err != nil {
		return err
	}
	_, err = q.Exec(ctx, `
INSERT INTO agreement_versions (id, agreement_id, version_no, status, hours_per_week, start_date, end_date,
                                recognition_ack, recognition_coauthor, recognition_cert, created_by)
VALUES ($1, $2, 1, 'draft', $3, $4, $5, $6, NULLIF($7, ''), $8, $9)`,
		d.VersionID, d.ID, d.HoursPerWeek, d.StartDate, d.EndDate,
		d.Recognition.Acknowledgement, d.Recognition.CoauthorCondition, d.Recognition.Certificate, d.OwnerID)
	if err != nil {
		return err
	}
	for _, role := range d.Roles {
		if _, err := q.Exec(ctx, `INSERT INTO agreement_version_roles (version_id, credit_role, degree) VALUES ($1, $2, 'supporting')`, d.VersionID, role); err != nil {
			return err
		}
	}
	return nil
}
