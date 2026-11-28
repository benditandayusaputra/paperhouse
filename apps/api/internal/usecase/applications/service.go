package applications

import (
	"cmp"
	"context"
	"errors"
	"slices"
	"strings"
	"time"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase"
)

type Repository interface {
	ExploreNeedIDs(ctx context.Context, f domain.ExploreFilter, today time.Time) ([]string, error)
	NeedCards(ctx context.Context, needIDs []string, studentID string) ([]domain.NeedCard, error)
	LockNeed(ctx context.Context, needID string) (domain.Need, error)
	CreateApplication(ctx context.Context, a domain.Application) error
	GetApplication(ctx context.Context, id string) (domain.Application, error)
	ListStudentApplications(ctx context.Context, studentID string) ([]domain.Application, error)
	ListApplicants(ctx context.Context, needID, status string) ([]domain.Application, error)
	UpdateApplicationStatus(ctx context.Context, id, from, to string, at time.Time) (bool, error)
	SetDeclineReason(ctx context.Context, id, reason string) error
	SetNeedStatus(ctx context.Context, needID, status string) error
	CreateAgreementDraft(ctx context.Context, d domain.NewAgreement) error
}

type Projects interface {
	GetProject(ctx context.Context, id string) (domain.Project, error)
	GetProjectBySlug(ctx context.Context, slug string) (domain.Project, error)
	GetNeed(ctx context.Context, id string) (domain.Need, error)
}

type Users interface {
	Get(ctx context.Context, id string) (domain.User, error)
}

type Files interface {
	GetFile(ctx context.Context, id string) (domain.File, error)
}

type Notifier interface {
	Notify(ctx context.Context, n domain.Notification) error
}

type Service struct {
	Notify   Notifier
	Repo     Repository
	Projects Projects
	Users    Users
	Files    Files
	Tx       usecase.TxManager
	Clock    clock.Clock
}

func (s *Service) today() time.Time { return clock.Day(s.Clock.Now()) }

func (s *Service) withMatch(cards []domain.NeedCard, student domain.User) {
	for i, c := range cards {
		if c.Need.Type != domain.NeedAssistant {
			continue
		}
		m := domain.MatchPercent(student.Skills, student.Program, c.Need.Skills, c.Project.Program)
		cards[i].MatchPercent = &m
	}
}

func (s *Service) Explore(ctx context.Context, actor domain.Actor, f domain.ExploreFilter, page usecase.Page) ([]domain.NeedCard, int, int, error) {
	student, err := s.Users.Get(ctx, actor.UserID)
	if err != nil {
		return nil, 0, 0, err
	}
	ids, err := s.Repo.ExploreNeedIDs(ctx, f, s.today())
	if err != nil {
		return nil, 0, 0, err
	}
	cards, err := s.Repo.NeedCards(ctx, ids, actor.UserID)
	if err != nil {
		return nil, 0, 0, err
	}
	s.withMatch(cards, student)
	slices.SortStableFunc(cards, func(a, b domain.NeedCard) int {
		if f.Sort != "newest" {
			if c := cmp.Compare(matchOf(b), matchOf(a)); c != 0 {
				return c
			}
			if c := compareDates(a.Need.ApplyBy, b.Need.ApplyBy); c != 0 {
				return c
			}
		}
		return b.Need.CreatedAt.Compare(a.Need.CreatedAt)
	})
	projects := map[string]bool{}
	for _, c := range cards {
		projects[c.Project.ID] = true
	}
	total := len(cards)
	start := min(page.Offset(), total)
	return cards[start:min(start+page.Size, total)], total, len(projects), nil
}

func matchOf(c domain.NeedCard) int {
	if c.MatchPercent == nil {
		return -1
	}
	return *c.MatchPercent
}

func compareDates(a, b *time.Time) int {
	switch {
	case a == nil && b == nil:
		return 0
	case a == nil:
		return 1
	case b == nil:
		return -1
	}
	return a.Compare(*b)
}

func (s *Service) StudentProject(ctx context.Context, actor domain.Actor, slug string) (domain.Project, []domain.NeedCard, error) {
	p, err := s.Projects.GetProjectBySlug(ctx, slug)
	if err != nil {
		return domain.Project{}, nil, err
	}
	if p.Status == domain.ProjectDraft {
		return domain.Project{}, nil, domain.ErrNotFound
	}
	ids := []string{}
	for _, n := range p.Needs {
		if n.Status != domain.NeedDraft {
			ids = append(ids, n.ID)
		}
	}
	cards, err := s.Repo.NeedCards(ctx, ids, actor.UserID)
	if err != nil {
		return domain.Project{}, nil, err
	}
	student, err := s.Users.Get(ctx, actor.UserID)
	if err != nil {
		return domain.Project{}, nil, err
	}
	s.withMatch(cards, student)
	slices.SortFunc(cards, func(a, b domain.NeedCard) int { return a.Need.CreatedAt.Compare(b.Need.CreatedAt) })
	return p, cards, nil
}

func (s *Service) Apply(ctx context.Context, actor domain.Actor, needID string, in domain.Application) (domain.Application, error) {
	in, fields := domain.NormalizeApplication(in)
	if in.CVFileID != "" {
		f, err := s.Files.GetFile(ctx, in.CVFileID)
		if err != nil || f.OwnerID != actor.UserID || f.Purpose != "cv" {
			fields["cvFileId"] = "Upload your CV again."
		}
	}
	if len(fields) > 0 {
		return domain.Application{}, domain.Validation(fields)
	}
	need, err := s.Projects.GetNeed(ctx, needID)
	if err != nil {
		return domain.Application{}, err
	}
	project, err := s.Projects.GetProject(ctx, need.ProjectID)
	if err != nil {
		return domain.Application{}, err
	}
	if project.Status == domain.ProjectDraft {
		return domain.Application{}, domain.ErrNotFound
	}
	if project.OwnerID == actor.UserID {
		return domain.Application{}, domain.ErrCannotApplyOwnProject
	}
	if need.Type != domain.NeedAssistant || need.Status != domain.NeedOpen || project.Status != domain.ProjectOpen ||
		need.ApplyBy == nil || need.ApplyBy.Before(s.today()) {
		return domain.Application{}, domain.ErrNeedNotOpen
	}
	student, err := s.Users.Get(ctx, actor.UserID)
	if err != nil {
		return domain.Application{}, err
	}
	in.ID = usecase.NewID()
	in.NeedID = need.ID
	in.StudentID = actor.UserID
	in.SubmittedAt = s.Clock.Now()
	in.MatchPercent = domain.MatchPercent(student.Skills, student.Program, need.Skills, project.Program)
	err = s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		if err := s.Repo.CreateApplication(ctx, in); err != nil {
			return err
		}
		return s.Notify.Notify(ctx, domain.Notification{
			ID: usecase.NewID(), UserID: project.OwnerID, Kind: "application_submitted", Tone: "info",
			Title: "New applicant for " + strings.ToLower(need.Title[:1]) + need.Title[1:], Body: student.Name + ", " + project.Title,
			Link: "/owner/applicants?need=" + need.ID + "&app=" + in.ID,
		})
	})
	if err != nil {
		return domain.Application{}, err
	}
	return s.Repo.GetApplication(ctx, in.ID)
}

func (s *Service) StudentApplications(ctx context.Context, actor domain.Actor) ([]domain.Application, error) {
	return s.Repo.ListStudentApplications(ctx, actor.UserID)
}

func (s *Service) Withdraw(ctx context.Context, actor domain.Actor, id string) (domain.Application, error) {
	a, err := s.Repo.GetApplication(ctx, id)
	if err != nil {
		return domain.Application{}, err
	}
	if a.StudentID != actor.UserID {
		return domain.Application{}, domain.ErrNotFound
	}
	next, ok := domain.NextApplicationStatus(a.Status, "withdraw")
	if !ok {
		return domain.Application{}, domain.ErrInvalidTransition
	}
	changed, err := s.Repo.UpdateApplicationStatus(ctx, id, a.Status, next, s.Clock.Now())
	if err != nil {
		return domain.Application{}, err
	}
	if !changed {
		return domain.Application{}, domain.ErrInvalidTransition
	}
	return s.Repo.GetApplication(ctx, id)
}

func (s *Service) ownedNeed(ctx context.Context, actor domain.Actor, needID string) (domain.Need, error) {
	need, err := s.Projects.GetNeed(ctx, needID)
	if err != nil {
		return domain.Need{}, err
	}
	project, err := s.Projects.GetProject(ctx, need.ProjectID)
	if err != nil {
		return domain.Need{}, err
	}
	if project.OwnerID != actor.UserID {
		return domain.Need{}, domain.ErrNotFound
	}
	return need, nil
}

func (s *Service) Applicants(ctx context.Context, actor domain.Actor, needID, status string) ([]domain.Application, error) {
	if _, err := s.ownedNeed(ctx, actor, needID); err != nil {
		return nil, err
	}
	return s.Repo.ListApplicants(ctx, needID, status)
}

func (s *Service) Applicant(ctx context.Context, actor domain.Actor, id string) (domain.Application, error) {
	a, err := s.Repo.GetApplication(ctx, id)
	if err != nil {
		return domain.Application{}, err
	}
	if a.Project.OwnerID != actor.UserID || a.Status == domain.AppWithdrawn {
		return domain.Application{}, domain.ErrNotFound
	}
	return a, nil
}

func (s *Service) Decide(ctx context.Context, actor domain.Actor, id, action, reason string) (domain.Application, error) {
	if action != "shortlist" && action != "decline" && action != "accept" {
		return domain.Application{}, domain.Validation(map[string]string{"action": "Choose shortlist, decline or accept."})
	}
	reason, fields := domain.NormalizeDeclineReason(action, reason)
	if fields != nil {
		return domain.Application{}, domain.Validation(fields)
	}
	a, err := s.Applicant(ctx, actor, id)
	if err != nil {
		return domain.Application{}, err
	}
	next, ok := domain.NextApplicationStatus(a.Status, action)
	if !ok {
		return domain.Application{}, domain.ErrInvalidTransition
	}
	err = s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		now := s.Clock.Now()
		if next != domain.AppAccepted {
			if err := s.transition(ctx, a, next, now); err != nil {
				return err
			}
			if next == domain.AppDeclined {
				return s.Repo.SetDeclineReason(ctx, a.ID, reason)
			}
			return nil
		}
		need, err := s.Repo.LockNeed(ctx, a.NeedID)
		if err != nil {
			return err
		}
		if need.Status != domain.NeedOpen || need.FilledSlots >= need.Slots {
			return domain.ErrNoSlotsLeft
		}
		if err := s.transition(ctx, a, next, now); err != nil {
			return err
		}
		if need.FilledSlots+1 >= need.Slots {
			if err := s.Repo.SetNeedStatus(ctx, need.ID, domain.NeedFilled); err != nil {
				return err
			}
		}
		project, err := s.Projects.GetProject(ctx, need.ProjectID)
		if err != nil {
			return err
		}
		start, end := domain.AgreementPeriod(project, need, s.today())
		return s.Repo.CreateAgreementDraft(ctx, domain.NewAgreement{
			ID: usecase.NewID(), VersionID: usecase.NewID(), ApplicationID: a.ID, ProjectID: project.ID,
			OwnerID: project.OwnerID, StudentID: a.StudentID, HoursPerWeek: need.HoursPerWeek,
			StartDate: start, EndDate: end, Recognition: need.Recognition, Roles: need.CreditRoles,
		})
	})
	if err != nil {
		return domain.Application{}, err
	}
	return s.Repo.GetApplication(ctx, id)
}

var statusNotice = map[string]struct{ prefix, tone string }{
	domain.AppShortlisted: {"Shortlisted for ", "info"},
	domain.AppAccepted:    {"Accepted for ", "ok"},
	domain.AppDeclined:    {"Not selected for ", "warn"},
}

func (s *Service) transition(ctx context.Context, a domain.Application, next string, at time.Time) error {
	changed, err := s.Repo.UpdateApplicationStatus(ctx, a.ID, a.Status, next, at)
	if err != nil {
		return err
	}
	if !changed {
		return domain.ErrInvalidTransition
	}
	notice, ok := statusNotice[next]
	if !ok {
		return nil
	}
	title := a.Need.Title
	if title != "" {
		title = strings.ToLower(title[:1]) + title[1:]
	}
	return s.Notify.Notify(ctx, domain.Notification{
		ID: usecase.NewID(), UserID: a.StudentID, Kind: "application_status", Tone: notice.tone,
		Title: notice.prefix + title, Body: a.Project.Title, Link: "/student/applications",
	})
}

type BulkResult struct {
	ID        string
	OK        bool
	ErrorCode string
}

func (s *Service) BulkDecide(ctx context.Context, actor domain.Actor, ids []string, action, reason string) ([]BulkResult, error) {
	if action != "shortlist" && action != "decline" {
		return nil, domain.Validation(map[string]string{"action": "Choose shortlist or decline."})
	}
	if _, fields := domain.NormalizeDeclineReason(action, reason); fields != nil {
		return nil, domain.Validation(fields)
	}
	if len(ids) == 0 || len(ids) > 50 {
		return nil, domain.Validation(map[string]string{"ids": "Choose 1 to 50 applicants."})
	}
	out := make([]BulkResult, len(ids))
	for i, id := range ids {
		out[i] = BulkResult{ID: id, OK: true}
		if _, err := s.Decide(ctx, actor, id, action, reason); err != nil {
			var de *domain.Error
			if !errors.As(err, &de) {
				return nil, err
			}
			out[i] = BulkResult{ID: id, ErrorCode: de.Code}
		}
	}
	return out, nil
}
