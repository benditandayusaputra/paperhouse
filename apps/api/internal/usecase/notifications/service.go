package notifications

import (
	"context"
	"fmt"
	"time"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase"
)

type Repository interface {
	ListNotifications(ctx context.Context, userID string, limit, offset int) ([]domain.Notification, int, int, error)
	MarkRead(ctx context.Context, userID string, ids []string, all bool, at time.Time) error
	NotifyOnce(ctx context.Context, n domain.Notification) (bool, error)
	WithJobLock(ctx context.Context, key int64, fn func(ctx context.Context) error) (bool, error)
}

type Agreements interface {
	ActiveAgreementIDs(ctx context.Context) ([]string, error)
	GetAgreement(ctx context.Context, id string) (domain.Agreement, error)
}

type Entries interface {
	EntryForWeek(ctx context.Context, agreementID string, week int) (string, error)
	GetEntry(ctx context.Context, id string) (domain.Entry, error)
}

type Service struct {
	Repo       Repository
	Agreements Agreements
	Entries    Entries
	Clock      clock.Clock
}

type Page struct {
	Items  []domain.Notification
	Total  int
	Unread int
}

func (s *Service) List(ctx context.Context, actor domain.Actor, page usecase.Page) (Page, error) {
	items, total, unread, err := s.Repo.ListNotifications(ctx, actor.UserID, page.Size, page.Offset())
	return Page{Items: items, Total: total, Unread: unread}, err
}

func (s *Service) MarkRead(ctx context.Context, actor domain.Actor, ids []string, all bool) error {
	if ids == nil {
		ids = []string{}
	}
	return s.Repo.MarkRead(ctx, actor.UserID, ids, all, s.Clock.Now())
}

const logDueLock = 7001

func (s *Service) RunLogDue(ctx context.Context) (int, error) {
	today := clock.Day(s.Clock.Now())
	sent := 0
	_, err := s.Repo.WithJobLock(ctx, logDueLock, func(ctx context.Context) error {
		ids, err := s.Agreements.ActiveAgreementIDs(ctx)
		if err != nil {
			return err
		}
		for _, id := range ids {
			a, err := s.Agreements.GetAgreement(ctx, id)
			if err != nil {
				return err
			}
			active, ok := a.InForce(today)
			if !ok {
				continue
			}
			week := domain.WeekNoFor(active.StartDate, today)
			if week < 1 || week > active.WeekCount() {
				continue
			}
			due := domain.WeekOf(active.StartDate, week).Due
			if today.Before(due.AddDate(0, 0, -2)) || today.After(due) {
				continue
			}
			if entryID, err := s.Entries.EntryForWeek(ctx, a.ID, week); err != nil {
				return err
			} else if entryID != "" {
				e, err := s.Entries.GetEntry(ctx, entryID)
				if err != nil {
					return err
				}
				if e.Status == domain.EntryPending || e.Status == domain.EntryVerified {
					continue
				}
			}
			created, err := s.Repo.NotifyOnce(ctx, domain.Notification{
				ID: usecase.NewID(), UserID: a.StudentID, Kind: "log_due", Tone: "warn",
				Title: fmt.Sprintf("Week %d log is due %s", week, due.Format("Monday")),
				Body:  fmt.Sprintf("%s, %s", a.Code, a.Project.Title), Link: "/student/logbook?agreement=" + a.ID,
			})
			if err != nil {
				return err
			}
			if created {
				sent++
			}
		}
		return nil
	})
	return sent, err
}

func (s *Service) Start(ctx context.Context, interval time.Duration, onError func(error)) {
	ticker := time.NewTicker(interval)
	go func() {
		defer ticker.Stop()
		for {
			if s.Clock.Now().In(clock.WIB).Hour() >= 8 {
				if _, err := s.RunLogDue(ctx); err != nil {
					onError(err)
				}
			}
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
			}
		}
	}()
}
