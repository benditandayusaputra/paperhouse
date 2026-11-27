package auth

import (
	"context"
	"errors"
	"time"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/token"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase"
)

type Users interface {
	Get(ctx context.Context, id string) (domain.User, error)
	FindByGoogleSub(ctx context.Context, sub string) (domain.User, error)
	FindByEmail(ctx context.Context, email string) (domain.User, error)
	Create(ctx context.Context, u domain.User) error
	LinkGoogle(ctx context.Context, userID, sub string) error
}

type Sessions interface {
	Create(ctx context.Context, s domain.Session) error
	FindByHash(ctx context.Context, hash []byte) (domain.Session, error)
	MarkRotated(ctx context.Context, id, replacedBy string, at time.Time) (bool, error)
	RevokeFamily(ctx context.Context, familyID string, at time.Time) error
	RevokeAllForUser(ctx context.Context, userID string, at time.Time) error
}

type Domains interface {
	IsAllowed(ctx context.Context, domain string) (bool, error)
	ListDomains(ctx context.Context) ([]string, error)
	CountBlocked(ctx context.Context, domain string, day time.Time) error
}

type Audit interface {
	Append(ctx context.Context, e domain.AuditEvent) error
}

type Identity struct {
	Subject       string
	Email         string
	EmailVerified bool
	Name          string
}

type Meta struct {
	UserAgent string
	IPHash    string
}

type Tokens struct {
	Access         string
	AccessExpires  time.Time
	Refresh        string
	RefreshExpires time.Time
}

type Result struct {
	User   domain.User
	Tokens Tokens
}

type Config struct {
	RefreshTTL  time.Duration
	DemoEnabled bool
}

var DemoPersonas = map[string]string{
	"student": "nadia.putri@student.demo.ac.id",
	"owner":   "rina.kartika@demo.ac.id",
	"admin":   "yusuf.hakim@demo.ac.id",
	"both":    "fajar.pratama@student.demo.ac.id",
}

var ErrEmailNotVerified = &domain.Error{Code: "unauthenticated", Message: "Use a Google account with a verified email."}

type Service struct {
	Users    Users
	Sessions Sessions
	Domains  Domains
	Audit    Audit
	Tx       usecase.TxManager
	Clock    clock.Clock
	Issuer   *token.Issuer
	Config   Config
}

func (s *Service) SignInWithGoogle(ctx context.Context, id Identity, meta Meta) (Result, error) {
	if !id.EmailVerified || id.Email == "" || id.Subject == "" {
		return Result{}, ErrEmailNotVerified
	}
	emailDomain := domain.EmailDomain(id.Email)
	allowed, err := s.Domains.IsAllowed(ctx, emailDomain)
	if err != nil {
		return Result{}, err
	}
	if !allowed {
		return Result{}, s.recordBlocked(ctx, emailDomain)
	}

	var res Result
	err = s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		user, err := s.findOrCreate(ctx, id, emailDomain)
		if err != nil {
			return err
		}
		res, err = s.startSession(ctx, user, domain.SignInGoogle, meta)
		return err
	})
	return res, err
}

func (s *Service) recordBlocked(ctx context.Context, emailDomain string) error {
	if err := s.Domains.CountBlocked(ctx, emailDomain, clock.Day(s.Clock.Now())); err != nil {
		return err
	}
	err := s.Audit.Append(ctx, domain.AuditEvent{
		ActorLabel:   "Unknown",
		Action:       domain.AuditSignInBlocked,
		SubjectType:  "domain",
		SubjectID:    emailDomain,
		SubjectLabel: emailDomain,
	})
	if err != nil {
		return err
	}
	return domain.ErrDomainNotAllowed
}

func (s *Service) findOrCreate(ctx context.Context, id Identity, emailDomain string) (domain.User, error) {
	user, err := s.Users.FindByGoogleSub(ctx, id.Subject)
	if err == nil {
		return user, nil
	}
	if !errors.Is(err, domain.ErrNotFound) {
		return domain.User{}, err
	}
	user, err = s.Users.FindByEmail(ctx, id.Email)
	if err == nil {
		return user, s.Users.LinkGoogle(ctx, user.ID, id.Subject)
	}
	if !errors.Is(err, domain.ErrNotFound) {
		return domain.User{}, err
	}
	user = domain.User{
		ID:          usecase.NewID(),
		GoogleSub:   id.Subject,
		Email:       id.Email,
		EmailDomain: emailDomain,
		Name:        domain.NameFromIdentity(id.Name, id.Email),
		LastView:    domain.ViewStudent,
		Privacy:     domain.Privacy{PortfolioMode: domain.PortfolioShare, EmailNotifications: true},
	}
	if err := s.Users.Create(ctx, user); err != nil {
		return domain.User{}, err
	}
	return s.Users.Get(ctx, user.ID)
}

func (s *Service) SignInDemo(ctx context.Context, persona string, meta Meta) (Result, error) {
	if !s.Config.DemoEnabled {
		return Result{}, domain.ErrFeatureDisabled
	}
	email, ok := DemoPersonas[persona]
	if !ok {
		return Result{}, domain.Validation(map[string]string{"persona": "Choose a demo account."})
	}
	var res Result
	err := s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		user, err := s.Users.FindByEmail(ctx, email)
		if errors.Is(err, domain.ErrNotFound) {
			return &domain.Error{Code: "not_found", Message: "Demo accounts are missing. Run make seed."}
		}
		if err != nil {
			return err
		}
		res, err = s.startSession(ctx, user, domain.SignInDemo, meta)
		return err
	})
	return res, err
}

func (s *Service) startSession(ctx context.Context, user domain.User, method string, meta Meta) (Result, error) {
	tokens, _, err := s.newSession(ctx, user, usecase.NewID(), method, meta)
	if err != nil {
		return Result{}, err
	}
	err = s.Audit.Append(ctx, domain.AuditEvent{
		ActorID:      user.ID,
		ActorLabel:   user.Name,
		Action:       domain.AuditSignIn,
		SubjectType:  "user",
		SubjectID:    user.ID,
		SubjectLabel: user.Name,
		Meta:         map[string]any{"method": method},
	})
	return Result{User: user, Tokens: tokens}, err
}

func (s *Service) newSession(ctx context.Context, user domain.User, familyID, method string, meta Meta) (Tokens, string, error) {
	now := s.Clock.Now()
	raw, hash, err := token.NewRefreshToken()
	if err != nil {
		return Tokens{}, "", err
	}
	sess := domain.Session{
		ID:          usecase.NewID(),
		UserID:      user.ID,
		FamilyID:    familyID,
		RefreshHash: hash,
		Method:      method,
		UserAgent:   meta.UserAgent,
		IPHash:      meta.IPHash,
		ExpiresAt:   now.Add(s.Config.RefreshTTL),
	}
	if err := s.Sessions.Create(ctx, sess); err != nil {
		return Tokens{}, "", err
	}
	access, err := s.Issuer.Issue(user.ID, sess.ID, user.Caps.List(), now)
	if err != nil {
		return Tokens{}, "", err
	}
	return Tokens{
		Access:         access,
		AccessExpires:  now.Add(s.Issuer.TTL()),
		Refresh:        raw,
		RefreshExpires: sess.ExpiresAt,
	}, sess.ID, nil
}

var errReused = errors.New("refresh token reused")

func (s *Service) Refresh(ctx context.Context, raw string, meta Meta) (Result, error) {
	if raw == "" {
		return Result{}, domain.ErrUnauthenticated
	}
	now := s.Clock.Now()
	sess, err := s.Sessions.FindByHash(ctx, token.HashRefresh(raw))
	if errors.Is(err, domain.ErrNotFound) {
		return Result{}, domain.ErrUnauthenticated
	}
	if err != nil {
		return Result{}, err
	}
	if sess.Spent() {
		return Result{}, s.revokeReused(ctx, sess.FamilyID)
	}
	if !now.Before(sess.ExpiresAt) {
		return Result{}, domain.ErrUnauthenticated
	}

	var res Result
	err = s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		user, err := s.Users.Get(ctx, sess.UserID)
		if err != nil {
			return err
		}
		tokens, newID, err := s.newSession(ctx, user, sess.FamilyID, sess.Method, meta)
		if err != nil {
			return err
		}
		rotated, err := s.Sessions.MarkRotated(ctx, sess.ID, newID, now)
		if err != nil {
			return err
		}
		if !rotated {
			return errReused
		}
		res = Result{User: user, Tokens: tokens}
		return nil
	})
	switch {
	case errors.Is(err, errReused):
		return Result{}, s.revokeReused(ctx, sess.FamilyID)
	case errors.Is(err, domain.ErrNotFound):
		return Result{}, domain.ErrUnauthenticated
	}
	return res, err
}

func (s *Service) revokeReused(ctx context.Context, familyID string) error {
	if err := s.Sessions.RevokeFamily(ctx, familyID, s.Clock.Now()); err != nil {
		return err
	}
	return domain.ErrSessionRevoked
}

func (s *Service) Logout(ctx context.Context, rawRefresh string) error {
	if rawRefresh == "" {
		return nil
	}
	sess, err := s.Sessions.FindByHash(ctx, token.HashRefresh(rawRefresh))
	if errors.Is(err, domain.ErrNotFound) {
		return nil
	}
	if err != nil {
		return err
	}
	return s.Sessions.RevokeFamily(ctx, sess.FamilyID, s.Clock.Now())
}

func (s *Service) LogoutAll(ctx context.Context, userID string) error {
	return s.Sessions.RevokeAllForUser(ctx, userID, s.Clock.Now())
}

func (s *Service) AllowedDomains(ctx context.Context) ([]string, error) {
	return s.Domains.ListDomains(ctx)
}

func (s *Service) Caps(ctx context.Context, userID string) (domain.Capabilities, error) {
	u, err := s.Users.Get(ctx, userID)
	return u.Caps, err
}
