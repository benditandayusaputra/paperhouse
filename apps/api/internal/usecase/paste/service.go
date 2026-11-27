package paste

import (
	"context"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase"
)

type Drafter interface {
	Draft(ctx context.Context, redacted string) (domain.ModelDraft, error)
	Model() string
}

type Repository interface {
	SaveDraft(ctx context.Context, d domain.PasteDraft, ownerID string) error
}

type Projects interface {
	GetProject(ctx context.Context, id string) (domain.Project, error)
}

type Service struct {
	Repo     Repository
	Projects Projects
	Drafter  Drafter
	Clock    clock.Clock
}

var ErrUpstream = &domain.Error{Code: "upstream_failed", Message: "The drafting service did not answer. Fill in the fields yourself or try again."}

func (s *Service) Draft(ctx context.Context, actor domain.Actor, projectID, message string) (domain.PasteDraft, error) {
	p, err := s.Projects.GetProject(ctx, projectID)
	if err != nil {
		return domain.PasteDraft{}, err
	}
	if p.OwnerID != actor.UserID {
		return domain.PasteDraft{}, domain.ErrNotFound
	}
	if !domain.ValidPasteMessage(message) {
		return domain.PasteDraft{}, domain.Validation(map[string]string{"message": "Paste a message of 1 to 2,000 characters."})
	}
	if s.Drafter == nil {
		return domain.PasteDraft{}, ErrUpstream
	}
	redacted := domain.RedactMessage(message)
	raw, err := s.Drafter.Draft(ctx, redacted)
	if err != nil {
		return domain.PasteDraft{}, ErrUpstream
	}
	d := domain.PasteDraft{
		ID: usecase.NewID(), ProjectID: projectID, Model: s.Drafter.Model(), Redacted: redacted,
		Fields: domain.NormalizeDraft(raw, clock.Day(s.Clock.Now())),
	}
	if err := s.Repo.SaveDraft(ctx, d, actor.UserID); err != nil {
		return domain.PasteDraft{}, err
	}
	return d, nil
}
