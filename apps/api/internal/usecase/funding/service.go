package funding

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase"
)

type Repository interface {
	ListGoals(ctx context.Context, projectID string) ([]domain.FundingGoal, error)
	GetGoal(ctx context.Context, id string) (domain.FundingGoal, error)
	GoalForNeed(ctx context.Context, needID string) (string, error)
	CreateGoal(ctx context.Context, g domain.FundingGoal) error
	UpdateGoal(ctx context.Context, g domain.FundingGoal) error
	LockGoal(ctx context.Context, id string) error
	AddPledge(ctx context.Context, p domain.Pledge) error
	ListPledges(ctx context.Context, goalID string) ([]domain.Pledge, error)
}

type Projects interface {
	GetProject(ctx context.Context, id string) (domain.Project, error)
	GetNeed(ctx context.Context, id string) (domain.Need, error)
}

type Notifier interface {
	Notify(ctx context.Context, n domain.Notification) error
}

type Audit interface {
	Append(ctx context.Context, e domain.AuditEvent) error
}

type Service struct {
	Repo     Repository
	Projects Projects
	Notify   Notifier
	Audit    Audit
	Tx       usecase.TxManager
	Clock    clock.Clock
}

func (s *Service) today() time.Time { return clock.Day(s.Clock.Now()) }

func (s *Service) ownedProject(ctx context.Context, actor domain.Actor, projectID string) (domain.Project, error) {
	p, err := s.Projects.GetProject(ctx, projectID)
	if err != nil {
		return domain.Project{}, err
	}
	if p.OwnerID != actor.UserID {
		return domain.Project{}, domain.ErrNotFound
	}
	return p, nil
}

func (s *Service) ownedGoal(ctx context.Context, actor domain.Actor, goalID string) (domain.FundingGoal, error) {
	g, err := s.Repo.GetGoal(ctx, goalID)
	if err != nil {
		return domain.FundingGoal{}, err
	}
	if _, err := s.ownedProject(ctx, actor, g.ProjectID); err != nil {
		return domain.FundingGoal{}, err
	}
	return g, nil
}

func (s *Service) Goals(ctx context.Context, actor domain.Actor, projectID string) ([]domain.FundingGoal, error) {
	if _, err := s.ownedProject(ctx, actor, projectID); err != nil {
		return nil, err
	}
	return s.Repo.ListGoals(ctx, projectID)
}

func (s *Service) CreateGoal(ctx context.Context, actor domain.Actor, projectID string, in domain.FundingGoal) (domain.FundingGoal, error) {
	if _, err := s.ownedProject(ctx, actor, projectID); err != nil {
		return domain.FundingGoal{}, err
	}
	g, fields := domain.NormalizeGoal(in, s.today())
	need, err := s.Projects.GetNeed(ctx, in.NeedID)
	if err != nil && !errors.Is(err, domain.ErrNotFound) {
		return domain.FundingGoal{}, err
	}
	if err != nil || need.ProjectID != projectID || need.Type != domain.NeedFunds {
		fields["needId"] = "Choose a funds need of this project."
	} else if existing, err := s.Repo.GoalForNeed(ctx, need.ID); err != nil {
		return domain.FundingGoal{}, err
	} else if existing != "" {
		fields["needId"] = "This need already has a funding goal."
	}
	if len(fields) > 0 {
		return domain.FundingGoal{}, domain.Validation(fields)
	}
	g.ID, g.ProjectID, g.Status = usecase.NewID(), projectID, domain.GoalOpen
	if err := s.Repo.CreateGoal(ctx, g); err != nil {
		return domain.FundingGoal{}, err
	}
	return s.Repo.GetGoal(ctx, g.ID)
}

func (s *Service) UpdateGoal(ctx context.Context, actor domain.Actor, goalID string, in domain.FundingGoal) (domain.FundingGoal, error) {
	current, err := s.ownedGoal(ctx, actor, goalID)
	if err != nil {
		return domain.FundingGoal{}, err
	}
	in.ID, in.NeedID, in.ProjectID = current.ID, current.NeedID, current.ProjectID
	if in.Status == "" {
		in.Status = current.Status
	}
	if in.OpenUntil.IsZero() {
		in.OpenUntil = current.OpenUntil
	}
	today := s.today()
	if in.Status == domain.GoalClosed && in.OpenUntil.Before(today) {
		today = in.OpenUntil
	}
	g, fields := domain.NormalizeGoal(in, today)
	if len(fields) > 0 {
		return domain.FundingGoal{}, domain.Validation(fields)
	}
	if err := s.Repo.UpdateGoal(ctx, g); err != nil {
		return domain.FundingGoal{}, err
	}
	return s.Repo.GetGoal(ctx, g.ID)
}

func (s *Service) Pledges(ctx context.Context, actor domain.Actor, goalID string) ([]domain.Pledge, error) {
	if _, err := s.ownedGoal(ctx, actor, goalID); err != nil {
		return nil, err
	}
	return s.Repo.ListPledges(ctx, goalID)
}

func (s *Service) publicGoal(ctx context.Context, goalID string) (domain.FundingGoal, domain.Project, error) {
	g, err := s.Repo.GetGoal(ctx, goalID)
	if err != nil {
		return domain.FundingGoal{}, domain.Project{}, err
	}
	p, err := s.Projects.GetProject(ctx, g.ProjectID)
	if err != nil {
		return domain.FundingGoal{}, domain.Project{}, err
	}
	if p.Status != domain.ProjectOpen && p.Status != domain.ProjectOngoing {
		return domain.FundingGoal{}, domain.Project{}, domain.ErrNotFound
	}
	return g, p, nil
}

func (s *Service) PublicGoal(ctx context.Context, goalID string) (domain.FundingGoal, error) {
	g, _, err := s.publicGoal(ctx, goalID)
	return g, err
}

func (s *Service) Pledge(ctx context.Context, goalID string, in domain.Pledge, acknowledged bool) (domain.FundingGoal, error) {
	p, err := domain.NormalizePledge(in, acknowledged)
	if err != nil {
		return domain.FundingGoal{}, err
	}
	err = s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		if err := s.Repo.LockGoal(ctx, goalID); err != nil {
			return err
		}
		g, project, err := s.publicGoal(ctx, goalID)
		if err != nil {
			return err
		}
		if !g.AcceptsPledges(s.today()) {
			return &domain.Error{Code: "invalid_transition", Message: "This funding goal is closed."}
		}
		p.ID, p.GoalID = usecase.NewID(), g.ID
		if err := s.Repo.AddPledge(ctx, p); err != nil {
			return err
		}
		name := p.PublicName()
		if err := s.Audit.Append(ctx, domain.AuditEvent{
			ActorLabel: name, Action: domain.AuditPledgeSimulated, SubjectType: "funding_goal", SubjectID: g.ID,
			SubjectLabel: fmt.Sprintf("%s (simulated Rp%d)", g.Title, p.Amount),
		}); err != nil {
			return err
		}
		return s.Notify.Notify(ctx, domain.Notification{
			ID: usecase.NewID(), UserID: project.OwnerID, Kind: "pledge_received", Tone: "ok",
			Title: "New simulated pledge", Body: fmt.Sprintf("%s, %s", name, g.Title), Link: "/owner/funding",
		})
	})
	if err != nil {
		return domain.FundingGoal{}, err
	}
	return s.Repo.GetGoal(ctx, goalID)
}
