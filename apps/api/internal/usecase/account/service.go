package account

import (
	"context"
	"time"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase"
)

type Users interface {
	Get(ctx context.Context, id string) (domain.User, error)
	Onboard(ctx context.Context, id string, caps domain.Capabilities, lastView string, p domain.Profile, privacy domain.Privacy, at time.Time) error
	ReplaceSkills(ctx context.Context, userID string, skills []string) error
	SetLastView(ctx context.Context, id, view string) error
}

type Onboarding struct {
	Role                string
	Profile             domain.Profile
	Privacy             domain.Privacy
	SigningAcknowledged bool
}

type Service struct {
	Users Users
	Tx    usecase.TxManager
	Clock clock.Clock
}

func (s *Service) Me(ctx context.Context, userID string) (domain.User, error) {
	return s.Users.Get(ctx, userID)
}

func (s *Service) Onboard(ctx context.Context, userID string, in Onboarding) (domain.User, error) {
	user, err := s.Users.Get(ctx, userID)
	if err != nil {
		return domain.User{}, err
	}
	if user.OnboardedAt != nil {
		return domain.User{}, domain.ErrInvalidTransition
	}
	profile, fields := domain.NormalizeProfile(in.Profile)
	caps, ok := domain.RoleCapabilities(in.Role)
	if !ok {
		fields["role"] = "Choose student, project owner or both."
	}
	if in.Privacy.PortfolioMode == "" {
		in.Privacy.PortfolioMode = domain.PortfolioShare
	}
	if !domain.ValidPortfolioMode(in.Privacy.PortfolioMode) {
		fields["privacy.portfolioMode"] = "Choose who can see your portfolio."
	}
	if !in.SigningAcknowledged {
		fields["signingAcknowledged"] = "Confirm that you understand how signing works."
	}
	if len(fields) > 0 {
		return domain.User{}, domain.Validation(fields)
	}
	caps.Admin = user.Caps.Admin
	lastView := domain.ViewStudent
	if !caps.Student {
		lastView = domain.ViewOwner
	}
	err = s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		if err := s.Users.Onboard(ctx, userID, caps, lastView, profile, in.Privacy, s.Clock.Now()); err != nil {
			return err
		}
		return s.Users.ReplaceSkills(ctx, userID, profile.Skills)
	})
	if err != nil {
		return domain.User{}, err
	}
	return s.Users.Get(ctx, userID)
}

func (s *Service) SetView(ctx context.Context, userID, view string) error {
	user, err := s.Users.Get(ctx, userID)
	if err != nil {
		return err
	}
	if (view != domain.ViewStudent && view != domain.ViewOwner) || !user.Caps.Has(view) {
		return domain.ErrForbidden
	}
	return s.Users.SetLastView(ctx, userID, view)
}
