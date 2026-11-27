package admin

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase"
)

type Repository interface {
	ListCampusDomains(ctx context.Context) ([]domain.CampusDomain, error)
	AddCampusDomain(ctx context.Context, d domain.CampusDomain, addedBy string) (bool, error)
	RemoveCampusDomain(ctx context.Context, name string) (domain.CampusDomain, error)
	BlockedSignins(ctx context.Context, since time.Time) ([]domain.BlockedDomain, error)
	ListUsers(ctx context.Context, query string, limit, offset int) ([]domain.AdminUser, int, error)
	ListAudit(ctx context.Context, f domain.AuditFilter, limit, offset int) ([]domain.AuditRecord, int, error)
	EachAudit(ctx context.Context, f domain.AuditFilter, fn func(domain.AuditRecord) error) error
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

func (s *Service) Domains(ctx context.Context) ([]domain.CampusDomain, error) {
	return s.Repo.ListCampusDomains(ctx)
}

func (s *Service) AddDomain(ctx context.Context, actor domain.Actor, name, audience string) (domain.CampusDomain, error) {
	d, fields := domain.NormalizeCampusDomain(name, audience)
	if len(fields) > 0 {
		return domain.CampusDomain{}, domain.Validation(fields)
	}
	admin, err := s.Users.Get(ctx, actor.UserID)
	if err != nil {
		return domain.CampusDomain{}, err
	}
	err = s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		added, err := s.Repo.AddCampusDomain(ctx, d, actor.UserID)
		if err != nil {
			return err
		}
		if !added {
			return domain.Validation(map[string]string{"domain": "This domain is already on the list."})
		}
		return s.Audit.Append(ctx, domain.AuditEvent{
			ActorID: actor.UserID, ActorLabel: admin.Name, Action: domain.AuditDomainAdded,
			SubjectType: "domain", SubjectID: d.Domain, SubjectLabel: fmt.Sprintf("%s (%s)", d.Domain, d.Audience),
		})
	})
	if err != nil {
		return domain.CampusDomain{}, err
	}
	return s.find(ctx, d.Domain)
}

func (s *Service) RemoveDomain(ctx context.Context, actor domain.Actor, name, confirm string) error {
	name = strings.ToLower(strings.TrimSpace(name))
	if strings.ToLower(strings.TrimSpace(confirm)) != name {
		return domain.Validation(map[string]string{"confirm": "The domain does not match yet."})
	}
	admin, err := s.Users.Get(ctx, actor.UserID)
	if err != nil {
		return err
	}
	return s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		removed, err := s.Repo.RemoveCampusDomain(ctx, name)
		if err != nil {
			return err
		}
		return s.Audit.Append(ctx, domain.AuditEvent{
			ActorID: actor.UserID, ActorLabel: admin.Name, Action: domain.AuditDomainRemoved,
			SubjectType: "domain", SubjectID: removed.Domain,
			SubjectLabel: fmt.Sprintf("%s (%s, %d users)", removed.Domain, removed.Audience, removed.UserCount),
		})
	})
}

func (s *Service) find(ctx context.Context, name string) (domain.CampusDomain, error) {
	list, err := s.Repo.ListCampusDomains(ctx)
	if err != nil {
		return domain.CampusDomain{}, err
	}
	for _, d := range list {
		if d.Domain == name {
			return d, nil
		}
	}
	return domain.CampusDomain{}, domain.ErrNotFound
}

func (s *Service) Blocked(ctx context.Context, days int) ([]domain.BlockedDomain, error) {
	if days < 1 || days > 90 {
		return nil, domain.Validation(map[string]string{"days": "Choose 1 to 90 days."})
	}
	since := clock.Day(s.Clock.Now()).AddDate(0, 0, 1-days)
	return s.Repo.BlockedSignins(ctx, since)
}

type UserPage struct {
	Items []domain.AdminUser
	Total int
}

func (s *Service) ListUsers(ctx context.Context, query string, page usecase.Page) (UserPage, error) {
	items, total, err := s.Repo.ListUsers(ctx, strings.TrimSpace(query), page.Size, page.Offset())
	return UserPage{Items: items, Total: total}, err
}

type AuditPage struct {
	Items []domain.AuditRecord
	Total int
}

func (s *Service) AuditLog(ctx context.Context, f domain.AuditFilter, page usecase.Page) (AuditPage, error) {
	f, err := normalizeFilter(f)
	if err != nil {
		return AuditPage{}, err
	}
	items, total, err := s.Repo.ListAudit(ctx, f, page.Size, page.Offset())
	return AuditPage{Items: items, Total: total}, err
}

func (s *Service) EachAudit(ctx context.Context, f domain.AuditFilter, fn func(domain.AuditRecord) error) error {
	f, err := normalizeFilter(f)
	if err != nil {
		return err
	}
	return s.Repo.EachAudit(ctx, f, fn)
}

func normalizeFilter(f domain.AuditFilter) (domain.AuditFilter, error) {
	fields := map[string]string{}
	if !domain.ValidAuditActions(f.Actions) {
		fields["action"] = "Unknown action."
	}
	if f.From != nil && f.To != nil && f.To.Before(*f.From) {
		fields["to"] = "The end date must be on or after the start date."
	}
	f.Query = strings.TrimSpace(f.Query)
	if len(f.Query) > 100 {
		fields["q"] = "Use 100 characters or fewer."
	}
	if len(fields) > 0 {
		return f, domain.Validation(fields)
	}
	return f, nil
}
