package consent

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"time"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase"
)

type Repository interface {
	ListSessions(ctx context.Context, projectID string) ([]domain.InformantSession, error)
	GetSession(ctx context.Context, id string) (domain.InformantSession, error)
	SessionBySlug(ctx context.Context, slug string) (domain.InformantSession, error)
	CreateSession(ctx context.Context, s domain.InformantSession) error
	UpdateSession(ctx context.Context, s domain.InformantSession) error
	LockProject(ctx context.Context, projectID string) error
	NextConsentNumber(ctx context.Context, projectID string) (int, error)
	CreateConsent(ctx context.Context, c domain.Consent) error
	ConsentByTokenHash(ctx context.Context, hash []byte) (domain.Consent, error)
	WithdrawConsent(ctx context.Context, id string, at, deleteBy time.Time) error
	ListConsents(ctx context.Context, projectID, status string) ([]domain.Consent, error)
}

type Projects interface {
	GetProject(ctx context.Context, id string) (domain.Project, error)
	GetNeed(ctx context.Context, id string) (domain.Need, error)
}

type Users interface {
	Get(ctx context.Context, id string) (domain.User, error)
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
	Users    Users
	Notify   Notifier
	Audit    Audit
	Tx       usecase.TxManager
	Clock    clock.Clock
	BaseURL  string
}

func (s *Service) ConsentURL(slug string) string  { return s.BaseURL + "/consent/" + slug }
func (s *Service) ReceiptURL(token string) string { return s.BaseURL + "/consent/receipt/" + token }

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

func (s *Service) Sessions(ctx context.Context, actor domain.Actor, projectID string) ([]domain.InformantSession, error) {
	if _, err := s.ownedProject(ctx, actor, projectID); err != nil {
		return nil, err
	}
	return s.Repo.ListSessions(ctx, projectID)
}

func (s *Service) CreateSession(ctx context.Context, actor domain.Actor, projectID string, in domain.InformantSession) (domain.InformantSession, error) {
	if _, err := s.ownedProject(ctx, actor, projectID); err != nil {
		return domain.InformantSession{}, err
	}
	sess, fields := domain.NormalizeSession(in, clock.Day(s.Clock.Now()))
	need, err := s.Projects.GetNeed(ctx, in.NeedID)
	if err != nil && !errors.Is(err, domain.ErrNotFound) {
		return domain.InformantSession{}, err
	}
	if err != nil || need.ProjectID != projectID || need.Type != domain.NeedInformant {
		fields["needId"] = "Choose an informant need of this project."
	}
	if len(fields) > 0 {
		return domain.InformantSession{}, domain.Validation(fields)
	}
	sess.ID, sess.ProjectID, sess.Slug = usecase.NewID(), projectID, domain.SessionSlug(sess.Topic)
	if err := s.Repo.CreateSession(ctx, sess); err != nil {
		return domain.InformantSession{}, err
	}
	return s.Repo.GetSession(ctx, sess.ID)
}

func (s *Service) UpdateSession(ctx context.Context, actor domain.Actor, id string, in domain.InformantSession) (domain.InformantSession, error) {
	current, err := s.Repo.GetSession(ctx, id)
	if err != nil {
		return domain.InformantSession{}, err
	}
	if _, err := s.ownedProject(ctx, actor, current.ProjectID); err != nil {
		return domain.InformantSession{}, err
	}
	in.ID, in.NeedID, in.ProjectID, in.Slug = current.ID, current.NeedID, current.ProjectID, current.Slug
	today := clock.Day(s.Clock.Now())
	if in.Status == domain.SessionClosed && !in.RetainUntil.IsZero() && in.RetainUntil.Before(today) {
		today = in.RetainUntil
	}
	sess, fields := domain.NormalizeSession(in, today)
	if sess.Slots < current.ConsentedCount {
		fields["slots"] = fmt.Sprintf("%d informants already consented.", current.ConsentedCount)
	}
	if len(fields) > 0 {
		return domain.InformantSession{}, domain.Validation(fields)
	}
	if err := s.Repo.UpdateSession(ctx, sess); err != nil {
		return domain.InformantSession{}, err
	}
	return s.Repo.GetSession(ctx, id)
}

func (s *Service) Consents(ctx context.Context, actor domain.Actor, projectID, status string) ([]domain.Consent, error) {
	if status != "" && status != domain.ConsentConsented && status != domain.ConsentWithdrawn {
		return nil, domain.Validation(map[string]string{"status": "Choose consented or withdrawn."})
	}
	if _, err := s.ownedProject(ctx, actor, projectID); err != nil {
		return nil, err
	}
	return s.Repo.ListConsents(ctx, projectID, status)
}

type PublicSession struct {
	Session domain.InformantSession
	Project domain.Project
}

func (s *Service) openSession(ctx context.Context, slug string) (PublicSession, error) {
	sess, err := s.Repo.SessionBySlug(ctx, slug)
	if err != nil {
		return PublicSession{}, err
	}
	p, err := s.Projects.GetProject(ctx, sess.ProjectID)
	if err != nil {
		return PublicSession{}, err
	}
	if sess.Status != domain.SessionOpen || (p.Status != domain.ProjectOpen && p.Status != domain.ProjectOngoing) {
		return PublicSession{}, domain.ErrNotFound
	}
	return PublicSession{Session: sess, Project: p}, nil
}

func (s *Service) PublicSession(ctx context.Context, slug string) (PublicSession, error) {
	return s.openSession(ctx, slug)
}

func hashToken(token string) []byte {
	sum := sha256.Sum256([]byte(token))
	return sum[:]
}

func (s *Service) Give(ctx context.Context, slug string, agree bool, version string) (domain.Consent, string, error) {
	if !agree {
		return domain.Consent{}, "", domain.Validation(map[string]string{"agree": "Tick the box to agree."})
	}
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return domain.Consent{}, "", err
	}
	token := base64.RawURLEncoding.EncodeToString(raw)
	var c domain.Consent
	err := s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		pub, err := s.openSession(ctx, slug)
		if err != nil {
			return err
		}
		if err := s.Repo.LockProject(ctx, pub.Project.ID); err != nil {
			return err
		}
		sess, err := s.Repo.GetSession(ctx, pub.Session.ID)
		if err != nil {
			return err
		}
		if version != sess.Consent.Version {
			return &domain.Error{Code: "version_conflict", Message: "The consent text changed. Read it again before you agree."}
		}
		if sess.SlotsLeft() == 0 {
			return domain.ErrNoSlotsLeft
		}
		n, err := s.Repo.NextConsentNumber(ctx, sess.ProjectID)
		if err != nil {
			return err
		}
		c = domain.Consent{
			ID: usecase.NewID(), SessionID: sess.ID, ProjectID: sess.ProjectID, Code: domain.ConsentCode(n),
			ConsentVersion: sess.Consent.Version, AgreedAt: s.Clock.Now(), TokenHash: hashToken(token),
		}
		if err := s.Repo.CreateConsent(ctx, c); err != nil {
			return err
		}
		if err := s.Audit.Append(ctx, domain.AuditEvent{
			ActorLabel: "Informant " + c.Code, Action: domain.AuditConsentGiven, SubjectType: "informant_session",
			SubjectID: sess.ID, SubjectLabel: fmt.Sprintf("%s, %s (%s)", c.Code, sess.Topic, sess.Consent.Version),
		}); err != nil {
			return err
		}
		return s.Notify.Notify(ctx, domain.Notification{
			ID: usecase.NewID(), UserID: pub.Project.OwnerID, Kind: "consent_received", Tone: "ok",
			Title: "New informant consent", Body: fmt.Sprintf("%s, %s", c.Code, sess.Topic), Link: "/owner/sessions",
		})
	})
	if err != nil {
		return domain.Consent{}, "", err
	}
	receipt, err := s.Receipt(ctx, token)
	return receipt, token, err
}

func (s *Service) Receipt(ctx context.Context, token string) (domain.Consent, error) {
	if len(token) != 43 {
		return domain.Consent{}, domain.ErrNotFound
	}
	c, err := s.Repo.ConsentByTokenHash(ctx, hashToken(token))
	if err != nil {
		return domain.Consent{}, err
	}
	p, err := s.Projects.GetProject(ctx, c.ProjectID)
	if err != nil {
		return domain.Consent{}, err
	}
	owner, err := s.Users.Get(ctx, p.OwnerID)
	if err != nil {
		return domain.Consent{}, err
	}
	c.OwnerName, c.OwnerEmail = owner.Name, owner.Email
	return c, nil
}

func (s *Service) Withdraw(ctx context.Context, token string) (domain.Consent, error) {
	c, err := s.Receipt(ctx, token)
	if err != nil || c.WithdrawnAt != nil {
		return c, err
	}
	now := s.Clock.Now()
	deleteBy := clock.Day(now).AddDate(0, 0, domain.WithdrawDeleteDays)
	err = s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		if err := s.Repo.WithdrawConsent(ctx, c.ID, now, deleteBy); err != nil {
			return err
		}
		return s.Audit.Append(ctx, domain.AuditEvent{
			ActorLabel: "Informant " + c.Code, Action: domain.AuditConsentWithdrawn, SubjectType: "informant_session",
			SubjectID: c.SessionID, SubjectLabel: fmt.Sprintf("%s, %s", c.Code, c.Session.Topic),
		})
	})
	if err != nil {
		return domain.Consent{}, err
	}
	return s.Receipt(ctx, token)
}
