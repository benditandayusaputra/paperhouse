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
	UpdateProfile(ctx context.Context, id string, p domain.Profile) error
	UpdatePrivacy(ctx context.Context, id string, privacy domain.Privacy) error
	RequestDeletion(ctx context.Context, requestID, userID string, at time.Time) (bool, error)
	SetAvatar(ctx context.Context, userID, fileID string) (bool, error)
}

type Audit interface {
	Append(ctx context.Context, e domain.AuditEvent) error
}

type Onboarding struct {
	Role                string
	Profile             domain.Profile
	Privacy             domain.Privacy
	SigningAcknowledged bool
}

type Service struct {
	Users Users
	Audit Audit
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

type ProfilePatch struct {
	Name     *string
	Title    *string
	Program  *string
	Semester *int
	Faculty  *string
	Bio      *string
	Skills   []string
}

type PrivacyPatch struct {
	PortfolioMode      *string
	Discoverable       *bool
	EmailNotifications *bool
}

func set[T any](dst *T, src *T) {
	if src != nil {
		*dst = *src
	}
}

func (s *Service) UpdateProfile(ctx context.Context, userID string, in ProfilePatch) (domain.User, error) {
	user, err := s.onboarded(ctx, userID)
	if err != nil {
		return domain.User{}, err
	}
	p := domain.Profile{Name: user.Name, Title: user.Title, Program: user.Program, Semester: user.Semester,
		Faculty: user.Faculty, Bio: user.Bio, Skills: user.Skills}
	set(&p.Name, in.Name)
	set(&p.Title, in.Title)
	set(&p.Program, in.Program)
	set(&p.Semester, in.Semester)
	set(&p.Faculty, in.Faculty)
	set(&p.Bio, in.Bio)
	if in.Skills != nil {
		p.Skills = in.Skills
	}
	profile, fields := domain.NormalizeProfile(p)
	if len(fields) > 0 {
		return domain.User{}, domain.Validation(fields)
	}
	err = s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		if err := s.Users.UpdateProfile(ctx, userID, profile); err != nil {
			return err
		}
		if in.Skills == nil {
			return nil
		}
		return s.Users.ReplaceSkills(ctx, userID, profile.Skills)
	})
	if err != nil {
		return domain.User{}, err
	}
	return s.Users.Get(ctx, userID)
}

func (s *Service) UpdatePrivacy(ctx context.Context, userID string, in PrivacyPatch) (domain.User, error) {
	user, err := s.onboarded(ctx, userID)
	if err != nil {
		return domain.User{}, err
	}
	privacy := user.Privacy
	set(&privacy.PortfolioMode, in.PortfolioMode)
	set(&privacy.Discoverable, in.Discoverable)
	set(&privacy.EmailNotifications, in.EmailNotifications)
	if !domain.ValidPortfolioMode(privacy.PortfolioMode) {
		return domain.User{}, domain.Validation(map[string]string{"portfolioMode": "Choose who can see your portfolio."})
	}
	if err := s.Users.UpdatePrivacy(ctx, userID, privacy); err != nil {
		return domain.User{}, err
	}
	return s.Users.Get(ctx, userID)
}

func (s *Service) RequestDeletion(ctx context.Context, userID string) error {
	user, err := s.Users.Get(ctx, userID)
	if err != nil {
		return err
	}
	return s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		created, err := s.Users.RequestDeletion(ctx, usecase.NewID(), userID, s.Clock.Now())
		if err != nil || !created {
			return err
		}
		return s.Audit.Append(ctx, domain.AuditEvent{
			ActorID: userID, ActorLabel: user.Name, Action: domain.AuditDeletionRequested,
			SubjectType: "user", SubjectID: userID, SubjectLabel: user.Name,
		})
	})
}

func (s *Service) onboarded(ctx context.Context, userID string) (domain.User, error) {
	user, err := s.Users.Get(ctx, userID)
	if err == nil && user.OnboardedAt == nil {
		return domain.User{}, domain.ErrInvalidTransition
	}
	return user, err
}

func (s *Service) SetAvatar(ctx context.Context, userID, fileID string) (domain.User, error) {
	ok, err := s.Users.SetAvatar(ctx, userID, fileID)
	if err != nil {
		return domain.User{}, err
	}
	if !ok {
		return domain.User{}, domain.Validation(map[string]string{"fileId": "Upload a PNG, JPG or WebP photo first."})
	}
	return s.Users.Get(ctx, userID)
}
