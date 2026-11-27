package postgres

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

type Funding struct {
	pool *pgxpool.Pool
}

func NewFunding(pool *pgxpool.Pool) *Funding {
	return &Funding{pool: pool}
}

const selectGoal = `
SELECT g.id, g.need_id, g.project_id, g.title, g.purpose, g.target_amount, g.open_until, g.status, g.created_at,
       COALESCE((SELECT sum(p.amount) FROM pledges p WHERE p.goal_id = g.id), 0)::bigint,
       (SELECT count(*) FROM pledges p WHERE p.goal_id = g.id)::int
FROM funding_goals g WHERE `

func scanGoal(row pgx.Row) (domain.FundingGoal, error) {
	var g domain.FundingGoal
	err := row.Scan(&g.ID, &g.NeedID, &g.ProjectID, &g.Title, &g.Purpose, &g.TargetAmount, &g.OpenUntil, &g.Status, &g.CreatedAt, &g.Pledged, &g.Supporters)
	return g, err
}

func (r *Funding) ListGoals(ctx context.Context, projectID string) ([]domain.FundingGoal, error) {
	rows, err := Conn(ctx, r.pool).Query(ctx, selectGoal+`g.project_id = $1 ORDER BY g.created_at`, projectID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.FundingGoal, error) { return scanGoal(row) })
}

func (r *Funding) GetGoal(ctx context.Context, id string) (domain.FundingGoal, error) {
	g, err := scanGoal(Conn(ctx, r.pool).QueryRow(ctx, selectGoal+`g.id = $1`, id))
	return g, notFound(err)
}

func (r *Funding) GoalForNeed(ctx context.Context, needID string) (string, error) {
	var id string
	err := Conn(ctx, r.pool).QueryRow(ctx, `SELECT id::text FROM funding_goals WHERE need_id = $1 LIMIT 1`, needID).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", nil
	}
	return id, err
}

func (r *Funding) CreateGoal(ctx context.Context, g domain.FundingGoal) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
INSERT INTO funding_goals (id, need_id, project_id, title, purpose, target_amount, open_until, status)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
		g.ID, g.NeedID, g.ProjectID, g.Title, g.Purpose, g.TargetAmount, g.OpenUntil, g.Status)
	return err
}

func (r *Funding) UpdateGoal(ctx context.Context, g domain.FundingGoal) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
UPDATE funding_goals SET title = $2, purpose = $3, target_amount = $4, open_until = $5, status = $6 WHERE id = $1`,
		g.ID, g.Title, g.Purpose, g.TargetAmount, g.OpenUntil, g.Status)
	return err
}

func (r *Funding) LockGoal(ctx context.Context, id string) error {
	var got string
	err := Conn(ctx, r.pool).QueryRow(ctx, `SELECT id::text FROM funding_goals WHERE id = $1 FOR UPDATE`, id).Scan(&got)
	return notFound(err)
}

func (r *Funding) AddPledge(ctx context.Context, p domain.Pledge) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
INSERT INTO pledges (id, goal_id, amount, display_name, anonymous, supporter_type, message, ip_hash)
VALUES ($1, $2, $3, NULLIF($4, ''), $5, $6, NULLIF($7, ''), NULLIF($8, ''))`,
		p.ID, p.GoalID, p.Amount, p.DisplayName, p.Anonymous, p.SupporterType, p.Message, p.IPHash)
	return err
}

func (r *Funding) ListPledges(ctx context.Context, goalID string) ([]domain.Pledge, error) {
	rows, err := Conn(ctx, r.pool).Query(ctx, `
SELECT id, goal_id, amount, COALESCE(display_name, ''), anonymous, supporter_type, COALESCE(message, ''), created_at
FROM pledges WHERE goal_id = $1 ORDER BY created_at DESC, id`, goalID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.Pledge, error) {
		var p domain.Pledge
		err := row.Scan(&p.ID, &p.GoalID, &p.Amount, &p.DisplayName, &p.Anonymous, &p.SupporterType, &p.Message, &p.CreatedAt)
		return p, err
	})
}
