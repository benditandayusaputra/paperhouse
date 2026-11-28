package projects

import (
	"context"
	"time"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase"
)

type Repository interface {
	SetCover(ctx context.Context, projectID, ownerID, fileID string) (bool, error)
	GetProject(ctx context.Context, id string) (domain.Project, error)
	GetProjectBySlug(ctx context.Context, slug string) (domain.Project, error)
	CreateProject(ctx context.Context, p domain.Project) error
	UpdateProject(ctx context.Context, p domain.Project) error
	DeleteProject(ctx context.Context, id string) error
	PublishProject(ctx context.Context, id string, at time.Time) error
	SetProjectStatus(ctx context.Context, id, status string, at time.Time) error
	TouchProject(ctx context.Context, id string, at time.Time) error
	ListOwnerProjects(ctx context.Context, ownerID, status string, limit, offset int) ([]domain.Project, int, error)
	GetNeed(ctx context.Context, id string) (domain.Need, error)
	CreateNeed(ctx context.Context, n domain.Need) error
	UpdateNeed(ctx context.Context, n domain.Need) error
	DeleteNeed(ctx context.Context, id string) error
	NeedHasApplications(ctx context.Context, id string) (bool, error)
	OwnerCounters(ctx context.Context, ownerID string) (domain.OwnerCounters, error)
}

type Users interface {
	Get(ctx context.Context, id string) (domain.User, error)
}

type Audit interface {
	Append(ctx context.Context, e domain.AuditEvent) error
}

type Service struct {
	Repo  Repository
	Users Users
	Audit Audit
	Tx    usecase.TxManager
	Clock clock.Clock
}

func (s *Service) today() time.Time { return clock.Day(s.Clock.Now()) }

func (s *Service) owned(ctx context.Context, actor domain.Actor, projectID string) (domain.Project, error) {
	p, err := s.Repo.GetProject(ctx, projectID)
	if err != nil {
		return domain.Project{}, err
	}
	if p.OwnerID != actor.UserID {
		return domain.Project{}, domain.ErrNotFound
	}
	return p, nil
}

func (s *Service) Create(ctx context.Context, actor domain.Actor, in domain.Project) (domain.Project, error) {
	in, fields := domain.NormalizeProject(in)
	if len(fields) > 0 {
		return domain.Project{}, domain.Validation(fields)
	}
	in.ID = usecase.NewID()
	in.OwnerID = actor.UserID
	in.Slug = domain.Slug(in.Title)
	if err := s.Repo.CreateProject(ctx, in); err != nil {
		return domain.Project{}, err
	}
	return s.Repo.GetProject(ctx, in.ID)
}

func (s *Service) Get(ctx context.Context, actor domain.Actor, id string) (domain.Project, error) {
	return s.owned(ctx, actor, id)
}

func (s *Service) Update(ctx context.Context, actor domain.Actor, id string, in domain.Project) (domain.Project, error) {
	p, err := s.owned(ctx, actor, id)
	if err != nil {
		return domain.Project{}, err
	}
	if p.Status == domain.ProjectClosed {
		return domain.Project{}, domain.ErrInvalidTransition
	}
	in, fields := domain.NormalizeProject(in)
	if len(fields) > 0 {
		return domain.Project{}, domain.Validation(fields)
	}
	in.ID, in.OwnerID, in.Slug = p.ID, p.OwnerID, p.Slug
	if p.PublishedAt == nil && in.Title != p.Title {
		in.Slug = domain.Slug(in.Title)
	}
	if err := s.Repo.UpdateProject(ctx, in); err != nil {
		return domain.Project{}, err
	}
	return s.Repo.GetProject(ctx, id)
}

func (s *Service) Delete(ctx context.Context, actor domain.Actor, id string) error {
	p, err := s.owned(ctx, actor, id)
	if err != nil {
		return err
	}
	if p.PublishedAt != nil {
		return &domain.Error{Code: "invalid_transition", Message: "Published projects cannot be deleted. Close the project instead."}
	}
	return s.Repo.DeleteProject(ctx, id)
}

func (s *Service) Publish(ctx context.Context, actor domain.Actor, id string) (domain.Project, error) {
	p, err := s.owned(ctx, actor, id)
	if err != nil {
		return domain.Project{}, err
	}
	if p.Status != domain.ProjectDraft {
		return domain.Project{}, domain.ErrInvalidTransition
	}
	if len(p.Needs) == 0 {
		return domain.Project{}, domain.ErrProjectHasNoNeeds
	}
	if err := s.Repo.PublishProject(ctx, id, s.Clock.Now()); err != nil {
		return domain.Project{}, err
	}
	return s.Repo.GetProject(ctx, id)
}

func (s *Service) ChangeStatus(ctx context.Context, actor domain.Actor, id, target string) (domain.Project, error) {
	p, err := s.owned(ctx, actor, id)
	if err != nil {
		return domain.Project{}, err
	}
	next, ok := domain.NextProjectStatus(p.Status, target)
	if !ok {
		return domain.Project{}, domain.ErrInvalidTransition
	}
	if err := s.Repo.SetProjectStatus(ctx, id, next, s.Clock.Now()); err != nil {
		return domain.Project{}, err
	}
	return s.Repo.GetProject(ctx, id)
}

func (s *Service) List(ctx context.Context, actor domain.Actor, status string, page usecase.Page) ([]domain.Project, int, error) {
	switch status {
	case "", domain.ProjectDraft, domain.ProjectOpen, domain.ProjectOngoing, domain.ProjectClosed:
	default:
		return nil, 0, domain.Validation(map[string]string{"status": "Unknown status."})
	}
	return s.Repo.ListOwnerProjects(ctx, actor.UserID, status, page.Size, page.Offset())
}

func (s *Service) AddNeed(ctx context.Context, actor domain.Actor, projectID string, in domain.Need) (domain.Need, error) {
	p, err := s.owned(ctx, actor, projectID)
	if err != nil {
		return domain.Need{}, err
	}
	if p.Status == domain.ProjectClosed || p.Status == domain.ProjectOngoing {
		return domain.Need{}, domain.ErrInvalidTransition
	}
	in.ID = ""
	need, fields := domain.NormalizeNeed(in, s.today())
	if msg := domain.ApplyByOutsideProject(need, p); msg != "" && fields["applyBy"] == "" {
		fields["applyBy"] = msg
	}
	if len(fields) > 0 {
		return domain.Need{}, domain.Validation(fields)
	}
	need.ID = usecase.NewID()
	need.ProjectID = p.ID
	need.Status = domain.NeedDraft
	if p.Status == domain.ProjectOpen {
		need.Status = domain.NeedOpen
	}
	err = s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		if err := s.Repo.CreateNeed(ctx, need); err != nil {
			return err
		}
		return s.Repo.TouchProject(ctx, p.ID, s.Clock.Now())
	})
	if err != nil {
		return domain.Need{}, err
	}
	return s.Repo.GetNeed(ctx, need.ID)
}

func (s *Service) ownedNeed(ctx context.Context, actor domain.Actor, needID string) (domain.Need, domain.Project, error) {
	n, err := s.Repo.GetNeed(ctx, needID)
	if err != nil {
		return domain.Need{}, domain.Project{}, err
	}
	p, err := s.owned(ctx, actor, n.ProjectID)
	return n, p, err
}

func (s *Service) UpdateNeed(ctx context.Context, actor domain.Actor, needID string, in domain.Need) (domain.Need, error) {
	current, p, err := s.ownedNeed(ctx, actor, needID)
	if err != nil {
		return domain.Need{}, err
	}
	if current.Status == domain.NeedClosed {
		return domain.Need{}, domain.ErrInvalidTransition
	}
	if in.Type != current.Type {
		return domain.Need{}, domain.Validation(map[string]string{"type": "The type of a need cannot change. Add a new need instead."})
	}
	in.ID, in.ProjectID, in.Status = current.ID, current.ProjectID, current.Status
	in.FilledSlots, in.ResourceQtyOffered, in.CreatedAt = current.FilledSlots, current.ResourceQtyOffered, current.CreatedAt
	need, fields := domain.NormalizeNeed(in, s.today())
	if in.Type == domain.NeedAssistant && need.Slots > 0 && need.Slots < current.FilledSlots {
		fields["slots"] = "Slots cannot be fewer than the people already accepted."
	}
	if msg := domain.ApplyByOutsideProject(need, p); msg != "" && fields["applyBy"] == "" {
		fields["applyBy"] = msg
	}
	if len(fields) > 0 {
		return domain.Need{}, domain.Validation(fields)
	}
	err = s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		if err := s.Repo.UpdateNeed(ctx, need); err != nil {
			return err
		}
		if err := s.Repo.TouchProject(ctx, p.ID, s.Clock.Now()); err != nil {
			return err
		}
		if p.PublishedAt == nil {
			return nil
		}
		owner, err := s.Users.Get(ctx, actor.UserID)
		if err != nil {
			return err
		}
		return s.Audit.Append(ctx, domain.AuditEvent{
			ActorID: actor.UserID, ActorLabel: owner.Name, Action: "edited",
			SubjectType: "need", SubjectID: need.ID, SubjectLabel: need.Title,
		})
	})
	if err != nil {
		return domain.Need{}, err
	}
	return s.Repo.GetNeed(ctx, needID)
}

func (s *Service) DeleteNeed(ctx context.Context, actor domain.Actor, needID string) error {
	_, p, err := s.ownedNeed(ctx, actor, needID)
	if err != nil {
		return err
	}
	has, err := s.Repo.NeedHasApplications(ctx, needID)
	if err != nil {
		return err
	}
	if has {
		return domain.ErrNeedHasApplicants
	}
	if p.Status == domain.ProjectOpen && len(p.Needs) == 1 {
		return &domain.Error{Code: "invalid_transition", Message: "An open project needs at least one need."}
	}
	return s.Repo.DeleteNeed(ctx, needID)
}

func (s *Service) Public(ctx context.Context, slug string) (domain.Project, error) {
	p, err := s.Repo.GetProjectBySlug(ctx, slug)
	if err != nil {
		return domain.Project{}, err
	}
	if p.Status == domain.ProjectDraft {
		return domain.Project{}, domain.ErrNotFound
	}
	visible := p.Needs[:0]
	for _, n := range p.Needs {
		if n.Status != domain.NeedDraft {
			visible = append(visible, n)
		}
	}
	p.Needs = visible
	return p, nil
}

type Dashboard struct {
	GreetingName string
	Today        time.Time
	Counters     domain.OwnerCounters
	OldestDays   int
	Projects     []domain.Project
}

func (s *Service) Dashboard(ctx context.Context, actor domain.Actor) (Dashboard, error) {
	user, err := s.Users.Get(ctx, actor.UserID)
	if err != nil {
		return Dashboard{}, err
	}
	counters, err := s.Repo.OwnerCounters(ctx, actor.UserID)
	if err != nil {
		return Dashboard{}, err
	}
	projects, _, err := s.Repo.ListOwnerProjects(ctx, actor.UserID, "", 6, 0)
	if err != nil {
		return Dashboard{}, err
	}
	d := Dashboard{GreetingName: user.GreetingName(), Today: s.today(), Counters: counters, Projects: projects}
	if counters.OldestWaiting != nil {
		d.OldestDays = int(d.Today.Sub(clock.Day(*counters.OldestWaiting)).Hours() / 24)
	}
	return d, nil
}

func (s *Service) SetCover(ctx context.Context, actor domain.Actor, projectID, fileID string) (domain.Project, error) {
	if _, err := s.owned(ctx, actor, projectID); err != nil {
		return domain.Project{}, err
	}
	ok, err := s.Repo.SetCover(ctx, projectID, actor.UserID, fileID)
	if err != nil {
		return domain.Project{}, err
	}
	if !ok {
		return domain.Project{}, domain.Validation(map[string]string{"fileId": "Upload a PNG, JPG or WebP image first."})
	}
	return s.Repo.GetProject(ctx, projectID)
}

func (s *Service) PublicCover(ctx context.Context, slug string) (string, error) {
	p, err := s.Public(ctx, slug)
	if err != nil {
		return "", err
	}
	if p.CoverFileID == "" {
		return "", domain.ErrNotFound
	}
	return p.CoverFileID, nil
}
