package postgres

import (
	"context"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

type Projects struct {
	pool *pgxpool.Pool
}

func NewProjects(pool *pgxpool.Pool) *Projects {
	return &Projects{pool: pool}
}

const selectProject = `
SELECT p.id, p.slug, p.owner_id, p.title, p.abstract, p.faculty, p.program, p.start_date, p.end_date,
       p.status, p.published_at, p.created_at, p.updated_at, COALESCE(p.cover_file_id::text, ''),
       o.name, COALESCE(o.title, ''), COALESCE(o.campus, ''),
       (SELECT count(*) FROM applications a JOIN needs n ON n.id = a.need_id
         WHERE n.project_id = p.id AND a.status <> 'withdrawn')
FROM projects p JOIN users o ON o.id = p.owner_id
WHERE `

func (r *Projects) project(ctx context.Context, where string, arg any) (domain.Project, error) {
	var p domain.Project
	err := Conn(ctx, r.pool).QueryRow(ctx, selectProject+where, arg).Scan(
		&p.ID, &p.Slug, &p.OwnerID, &p.Title, &p.Abstract, &p.Faculty, &p.Program, &p.StartDate, &p.EndDate,
		&p.Status, &p.PublishedAt, &p.CreatedAt, &p.UpdatedAt, &p.CoverFileID,
		&p.Owner.Name, &p.Owner.Title, &p.Owner.Campus, &p.ApplicantCount)
	if err != nil {
		return domain.Project{}, notFound(err)
	}
	p.Owner.ID = p.OwnerID
	p.Needs, err = r.needs(ctx, "n.project_id = $1 ORDER BY n.created_at, n.id", p.ID)
	return p, err
}

func (r *Projects) GetProject(ctx context.Context, id string) (domain.Project, error) {
	return r.project(ctx, "p.id = $1", id)
}

func (r *Projects) GetProjectBySlug(ctx context.Context, slug string) (domain.Project, error) {
	return r.project(ctx, "p.slug = $1", slug)
}

func (r *Projects) CreateProject(ctx context.Context, p domain.Project) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
INSERT INTO projects (id, slug, owner_id, title, abstract, faculty, program, start_date, end_date, status)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'draft')`,
		p.ID, p.Slug, p.OwnerID, p.Title, p.Abstract, p.Faculty, p.Program, p.StartDate, p.EndDate)
	return err
}

func (r *Projects) UpdateProject(ctx context.Context, p domain.Project) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
UPDATE projects SET slug = $2, title = $3, abstract = $4, faculty = $5, program = $6,
       start_date = $7, end_date = $8, updated_at = now()
WHERE id = $1`, p.ID, p.Slug, p.Title, p.Abstract, p.Faculty, p.Program, p.StartDate, p.EndDate)
	return err
}

func (r *Projects) DeleteProject(ctx context.Context, id string) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `DELETE FROM projects WHERE id = $1 AND published_at IS NULL`, id)
	return err
}

func (r *Projects) PublishProject(ctx context.Context, id string, at time.Time) error {
	q := Conn(ctx, r.pool)
	if _, err := q.Exec(ctx, `UPDATE projects SET status = 'open', published_at = $2, updated_at = $2 WHERE id = $1`, id, at); err != nil {
		return err
	}
	_, err := q.Exec(ctx, `UPDATE needs SET status = 'open', updated_at = $2 WHERE project_id = $1 AND status = 'draft'`, id, at)
	return err
}

func (r *Projects) SetProjectStatus(ctx context.Context, id, status string, at time.Time) error {
	q := Conn(ctx, r.pool)
	_, err := q.Exec(ctx, `
UPDATE projects SET status = $2, updated_at = $3, closed_at = CASE WHEN $2 = 'closed' THEN $3 ELSE closed_at END
WHERE id = $1`, id, status, at)
	if err != nil {
		return err
	}
	_, err = q.Exec(ctx, `UPDATE needs SET status = 'closed', updated_at = $2 WHERE project_id = $1 AND status IN ('open', 'filled')`, id, at)
	return err
}

func (r *Projects) ListOwnerProjects(ctx context.Context, ownerID, status string, limit, offset int) ([]domain.Project, int, error) {
	rows, err := Conn(ctx, r.pool).Query(ctx, `
SELECT p.id, p.slug, p.title, p.status, p.start_date, p.end_date, p.updated_at, COALESCE(p.cover_file_id::text, ''),
       (SELECT count(*) FROM needs n WHERE n.project_id = p.id),
       (SELECT count(*) FROM applications a JOIN needs n ON n.id = a.need_id
         WHERE n.project_id = p.id AND a.status <> 'withdrawn'),
       count(*) OVER ()
FROM projects p
WHERE p.owner_id = $1 AND ($2 = '' OR p.status = $2)
ORDER BY p.updated_at DESC, p.id
LIMIT $3 OFFSET $4`, ownerID, status, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	total := 0
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.Project, error) {
		var p domain.Project
		err := row.Scan(&p.ID, &p.Slug, &p.Title, &p.Status, &p.StartDate, &p.EndDate, &p.UpdatedAt, &p.CoverFileID,
			&p.NeedCount, &p.ApplicantCount, &total)
		return p, err
	})
	return list, total, err
}

const selectNeed = `
SELECT n.id, n.project_id, n.type, n.status, n.source, n.title, n.description,
       COALESCE(n.hours_per_week, 0), COALESCE(n.duration_weeks, 0), COALESCE(n.slots, 0),
       COALESCE(n.work_mode, ''), n.apply_by,
       n.recognition_ack, COALESCE(n.recognition_coauthor, ''), n.recognition_cert,
       COALESCE(n.informant_target, 0), COALESCE(n.session_minutes, 0), COALESCE(n.informant_mode, ''),
       COALESCE(n.funds_target, 0), COALESCE(n.resource_item, ''), COALESCE(n.resource_qty_needed, 0),
       n.resource_qty_offered, n.created_at,
       COALESCE(ARRAY(SELECT s.name::text FROM need_skills ns JOIN skills s ON s.id = ns.skill_id
                      WHERE ns.need_id = n.id ORDER BY ns.position), '{}'),
       COALESCE(ARRAY(SELECT r.credit_role FROM need_credit_roles r WHERE r.need_id = n.id), '{}'),
       (SELECT count(*) FROM applications a WHERE a.need_id = n.id AND a.status = 'accepted'),
       COALESCE((SELECT g.id::text FROM funding_goals g WHERE g.need_id = n.id ORDER BY g.created_at LIMIT 1), ''),
       COALESCE((SELECT sum(p.amount) FROM pledges p JOIN funding_goals g ON g.id = p.goal_id WHERE g.need_id = n.id), 0)::bigint,
       COALESCE((SELECT s.slug FROM informant_sessions s WHERE s.need_id = n.id AND s.status = 'open' ORDER BY s.starts_at LIMIT 1), ''),
       (SELECT count(*) FROM consents c JOIN informant_sessions s ON s.id = c.session_id WHERE s.need_id = n.id AND c.withdrawn_at IS NULL)::int
FROM needs n
WHERE `

func scanNeed(row pgx.Row) (domain.Need, error) {
	var n domain.Need
	err := row.Scan(&n.ID, &n.ProjectID, &n.Type, &n.Status, &n.Source, &n.Title, &n.Description,
		&n.HoursPerWeek, &n.DurationWeeks, &n.Slots, &n.WorkMode, &n.ApplyBy,
		&n.Recognition.Acknowledgement, &n.Recognition.CoauthorCondition, &n.Recognition.Certificate,
		&n.InformantTarget, &n.SessionMinutes, &n.InformantMode,
		&n.FundsTarget, &n.ResourceItem, &n.ResourceQtyNeeded, &n.ResourceQtyOffered, &n.CreatedAt,
		&n.Skills, &n.CreditRoles, &n.FilledSlots,
		&n.FundingGoalID, &n.FundsPledged, &n.ConsentSessionSlug, &n.InformantConsented)
	slices.SortFunc(n.CreditRoles, func(a, b string) int { return domain.CreditRoleIndex(a) - domain.CreditRoleIndex(b) })
	return n, err
}

func (r *Projects) needs(ctx context.Context, where string, args ...any) ([]domain.Need, error) {
	rows, err := Conn(ctx, r.pool).Query(ctx, selectNeed+where, args...)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.Need, error) { return scanNeed(row) })
}

func (r *Projects) GetNeed(ctx context.Context, id string) (domain.Need, error) {
	n, err := scanNeed(Conn(ctx, r.pool).QueryRow(ctx, selectNeed+"n.id = $1", id))
	return n, notFound(err)
}

func needArgs(n domain.Need) []any {
	return []any{
		n.ID, n.ProjectID, n.Type, n.Status, n.Source, n.Title, n.Description,
		n.HoursPerWeek, n.DurationWeeks, n.Slots, n.WorkMode, n.ApplyBy,
		n.Recognition.Acknowledgement, n.Recognition.CoauthorCondition, n.Recognition.Certificate,
		n.InformantTarget, n.SessionMinutes, n.InformantMode, n.FundsTarget, n.ResourceItem, n.ResourceQtyNeeded,
	}
}

func (r *Projects) CreateNeed(ctx context.Context, n domain.Need) error {
	q := Conn(ctx, r.pool)
	_, err := q.Exec(ctx, `
INSERT INTO needs (id, project_id, type, status, source, title, description,
                   hours_per_week, duration_weeks, slots, work_mode, apply_by,
                   recognition_ack, recognition_coauthor, recognition_cert,
                   informant_target, session_minutes, informant_mode, funds_target, resource_item, resource_qty_needed)
VALUES ($1, $2, $3, $4, $5, $6, $7,
        NULLIF($8, 0), NULLIF($9, 0), NULLIF($10, 0), NULLIF($11, ''), $12,
        $13, NULLIF($14, ''), $15,
        NULLIF($16, 0), NULLIF($17, 0), NULLIF($18, ''), NULLIF($19::bigint, 0), NULLIF($20, ''), NULLIF($21, 0))`,
		needArgs(n)...)
	if err != nil {
		return err
	}
	return r.replaceNeedLists(ctx, q, n)
}

func (r *Projects) UpdateNeed(ctx context.Context, n domain.Need) error {
	q := Conn(ctx, r.pool)
	_, err := q.Exec(ctx, `
UPDATE needs SET type = $3, status = $4, source = $5, title = $6, description = $7,
       hours_per_week = NULLIF($8, 0), duration_weeks = NULLIF($9, 0), slots = NULLIF($10, 0),
       work_mode = NULLIF($11, ''), apply_by = $12,
       recognition_ack = $13, recognition_coauthor = NULLIF($14, ''), recognition_cert = $15,
       informant_target = NULLIF($16, 0), session_minutes = NULLIF($17, 0), informant_mode = NULLIF($18, ''),
       funds_target = NULLIF($19::bigint, 0), resource_item = NULLIF($20, ''), resource_qty_needed = NULLIF($21, 0),
       updated_at = now()
WHERE id = $1 AND project_id = $2`, needArgs(n)...)
	if err != nil {
		return err
	}
	return r.replaceNeedLists(ctx, q, n)
}

func (r *Projects) replaceNeedLists(ctx context.Context, q Querier, n domain.Need) error {
	if _, err := q.Exec(ctx, `DELETE FROM need_skills WHERE need_id = $1`, n.ID); err != nil {
		return err
	}
	if _, err := q.Exec(ctx, `DELETE FROM need_credit_roles WHERE need_id = $1`, n.ID); err != nil {
		return err
	}
	for i, name := range n.Skills {
		id, err := skillID(ctx, q, name)
		if err != nil {
			return err
		}
		if _, err := q.Exec(ctx, `INSERT INTO need_skills (need_id, skill_id, position) VALUES ($1, $2, $3)`, n.ID, id, i); err != nil {
			return err
		}
	}
	for _, role := range n.CreditRoles {
		if _, err := q.Exec(ctx, `INSERT INTO need_credit_roles (need_id, credit_role) VALUES ($1, $2)`, n.ID, role); err != nil {
			return err
		}
	}
	return nil
}

func (r *Projects) DeleteNeed(ctx context.Context, id string) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `DELETE FROM needs WHERE id = $1`, id)
	return err
}

func (r *Projects) NeedHasApplications(ctx context.Context, id string) (bool, error) {
	var ok bool
	err := Conn(ctx, r.pool).QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM applications WHERE need_id = $1)`, id).Scan(&ok)
	return ok, err
}

func (r *Projects) TouchProject(ctx context.Context, id string, at time.Time) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `UPDATE projects SET updated_at = $2 WHERE id = $1`, id, at)
	return err
}

func (r *Projects) OwnerCounters(ctx context.Context, ownerID string) (domain.OwnerCounters, error) {
	var c domain.OwnerCounters
	err := Conn(ctx, r.pool).QueryRow(ctx, `
SELECT
  (SELECT count(*) FROM needs n JOIN projects p ON p.id = n.project_id WHERE p.owner_id = $1 AND n.status = 'open'),
  (SELECT count(DISTINCT p.id) FROM needs n JOIN projects p ON p.id = n.project_id WHERE p.owner_id = $1 AND n.status = 'open'),
  (SELECT count(*) FROM applications a JOIN needs n ON n.id = a.need_id JOIN projects p ON p.id = n.project_id
    WHERE p.owner_id = $1 AND a.status IN ('submitted', 'shortlisted')),
  (SELECT count(*) FROM applications a JOIN needs n ON n.id = a.need_id JOIN projects p ON p.id = n.project_id
    WHERE p.owner_id = $1 AND a.status IN ('submitted', 'shortlisted') AND n.type = 'assistant'),
  (SELECT count(*) FROM log_entries e JOIN agreements g ON g.id = e.agreement_id WHERE g.owner_id = $1 AND e.status = 'pending'),
  (SELECT min(e.submitted_at) FROM log_entries e JOIN agreements g ON g.id = e.agreement_id WHERE g.owner_id = $1 AND e.status = 'pending'),
  (SELECT count(*) FROM agreements g WHERE g.owner_id = $1 AND g.status = 'awaiting_student'),
  (SELECT count(*) FROM projects p WHERE p.owner_id = $1 AND p.status = 'draft')`, ownerID).Scan(
		&c.OpenNeeds, &c.OpenNeedsProjects, &c.Applicants, &c.ApplicantsAssistant,
		&c.LogsToVerify, &c.OldestWaiting, &c.AgreementsAwaiting, &c.DraftProjects)
	return c, err
}

func (r *Projects) SetCover(ctx context.Context, projectID, ownerID, fileID string) (bool, error) {
	tag, err := Conn(ctx, r.pool).Exec(ctx, `
UPDATE projects SET cover_file_id = NULLIF($3, '')::uuid, updated_at = now()
WHERE id = $1 AND owner_id = $2 AND ($3 = '' OR EXISTS (
    SELECT 1 FROM files f WHERE f.id = NULLIF($3, '')::uuid AND f.owner_id = $2 AND f.purpose = 'cover' AND f.deleted_at IS NULL))`,
		projectID, ownerID, fileID)
	return tag.RowsAffected() == 1, err
}
