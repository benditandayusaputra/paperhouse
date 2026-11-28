package logbook

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/canonical"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/signer"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase"
)

type Repository interface {
	GetEntry(ctx context.Context, id string) (domain.Entry, error)
	LockEntry(ctx context.Context, id string) error
	ListEntries(ctx context.Context, agreementID string) ([]domain.Entry, error)
	EntryForWeek(ctx context.Context, agreementID string, week int) (string, error)
	CreateEntry(ctx context.Context, e domain.Entry, v domain.EntryVersion) (domain.Entry, error)
	InsertVersion(ctx context.Context, v domain.EntryVersion) error
	UpdateVersion(ctx context.Context, v domain.EntryVersion) error
	SetEntryState(ctx context.Context, id, status string, currentVersion int, submittedAt *time.Time) error
	MarkVerified(ctx context.Context, v domain.EntryVersion) (bool, error)
	MarkReturned(ctx context.Context, versionID, ownerID, note string, at time.Time) (bool, error)
	DeleteEntry(ctx context.Context, id string) error
	QueueEntryIDs(ctx context.Context, ownerID, projectID, status string) ([]string, error)
	EntriesByID(ctx context.Context, ids []string) ([]domain.Entry, error)
	OwnerEntryCounts(ctx context.Context, ownerID, projectID string) (map[string]int, error)
}

type Agreements interface {
	GetAgreement(ctx context.Context, id string) (domain.Agreement, error)
}

type Files interface {
	GetFile(ctx context.Context, id string) (domain.File, error)
}

type Notifier interface {
	Notify(ctx context.Context, n domain.Notification) error
}

type Audit interface {
	Append(ctx context.Context, e domain.AuditEvent) error
}

type Signer interface {
	Sign(kind string, canonical []byte) (signer.Signature, error)
}

type Service struct {
	Repo       Repository
	Agreements Agreements
	Files      Files
	Notify     Notifier
	Audit      Audit
	Signer     Signer
	Tx         usecase.TxManager
	Clock      clock.Clock
}

func (s *Service) today() time.Time { return clock.Day(s.Clock.Now()) }

func (s *Service) load(ctx context.Context, id string) (domain.Entry, error) {
	e, err := s.Repo.GetEntry(ctx, id)
	if err != nil {
		return domain.Entry{}, err
	}
	a, err := s.Agreements.GetAgreement(ctx, e.AgreementID)
	if err != nil {
		return domain.Entry{}, err
	}
	e.Week = domain.WeekOf(domain.AgreementStart(a), e.WeekNo)
	return e, nil
}

type Logbook struct {
	Agreement domain.Agreement
	Active    domain.AgreementVersion
	Entries   []domain.Entry
}

func (s *Service) studentAgreement(ctx context.Context, actor domain.Actor, agreementID string) (domain.Agreement, domain.AgreementVersion, error) {
	a, err := s.Agreements.GetAgreement(ctx, agreementID)
	if err != nil {
		return domain.Agreement{}, domain.AgreementVersion{}, err
	}
	if a.StudentID != actor.UserID {
		return domain.Agreement{}, domain.AgreementVersion{}, domain.ErrNotFound
	}
	active, ok := a.InForce(s.today())
	if !ok {
		return a, domain.AgreementVersion{}, domain.ErrAgreementNotActive
	}
	return a, active, nil
}

func (s *Service) List(ctx context.Context, actor domain.Actor, agreementID string) (Logbook, error) {
	a, active, err := s.studentAgreement(ctx, actor, agreementID)
	if err != nil && !errors.Is(err, domain.ErrAgreementNotActive) {
		return Logbook{}, err
	}
	if err != nil {
		if prev, ok := a.Active(); ok {
			active = prev
		} else {
			return Logbook{}, err
		}
	}
	entries, err := s.Repo.ListEntries(ctx, agreementID)
	for i := range entries {
		entries[i].Week = domain.WeekOf(active.StartDate, entries[i].WeekNo)
	}
	return Logbook{Agreement: a, Active: active, Entries: entries}, err
}

func (s *Service) checkFile(ctx context.Context, actor domain.Actor, v *domain.EntryVersion, fields map[string]string) {
	if v.FileID == "" {
		return
	}
	f, err := s.Files.GetFile(ctx, v.FileID)
	if err != nil || f.OwnerID != actor.UserID || f.Purpose != "evidence" {
		fields["fileId"] = "Upload the attachment again."
		return
	}
	v.File = &f
}

func (s *Service) notifyOwner(ctx context.Context, a domain.Agreement, e domain.Entry) error {
	return s.Notify.Notify(ctx, domain.Notification{
		ID: usecase.NewID(), UserID: a.OwnerID, Kind: "entry_submitted", Tone: "info",
		Title: "New log entry to verify", Body: fmt.Sprintf("%s, week %d", a.Student.Name, e.WeekNo), Link: "/owner/verify",
	})
}

func (s *Service) Create(ctx context.Context, actor domain.Actor, agreementID string, in domain.EntryVersion, submit bool) (domain.Entry, error) {
	a, active, err := s.studentAgreement(ctx, actor, agreementID)
	if err != nil {
		return domain.Entry{}, err
	}
	v, fields := domain.NormalizeEntryVersion(in, active, s.today())
	s.checkFile(ctx, actor, &v, fields)
	if len(fields) > 0 {
		return domain.Entry{}, domain.Validation(fields)
	}
	week := domain.WeekNoFor(active.StartDate, v.WorkDate)
	if existing, err := s.Repo.EntryForWeek(ctx, agreementID, week); err != nil || existing != "" {
		if err != nil {
			return domain.Entry{}, err
		}
		return domain.Entry{}, &domain.Error{Code: "entry_exists_for_week", Message: "You already have an entry for this week.", Fields: map[string]string{"entryId": existing}}
	}
	now := s.Clock.Now()
	e := domain.Entry{ID: usecase.NewID(), AgreementID: agreementID, StudentID: actor.UserID, WeekNo: week, Status: domain.EntryDraft}
	v.ID, v.EntryID, v.No, v.Status, v.CreatedAt = usecase.NewID(), e.ID, 1, domain.EntryDraft, now
	if submit {
		e.Status, v.Status, e.SubmittedAt, v.SubmittedAt = domain.EntryPending, domain.EntryPending, &now, &now
	}
	err = s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		created, err := s.Repo.CreateEntry(ctx, e, v)
		if err != nil || !submit {
			return err
		}
		return s.notifyOwner(ctx, a, created)
	})
	if err != nil {
		return domain.Entry{}, err
	}
	return s.load(ctx, e.ID)
}

func (s *Service) ownEntry(ctx context.Context, actor domain.Actor, id string) (domain.Entry, domain.Agreement, domain.AgreementVersion, error) {
	e, err := s.Repo.GetEntry(ctx, id)
	if err != nil {
		return domain.Entry{}, domain.Agreement{}, domain.AgreementVersion{}, err
	}
	if e.StudentID != actor.UserID {
		return domain.Entry{}, domain.Agreement{}, domain.AgreementVersion{}, domain.ErrNotFound
	}
	a, active, err := s.studentAgreement(ctx, actor, e.AgreementID)
	return e, a, active, err
}

func (s *Service) Update(ctx context.Context, actor domain.Actor, id string, in domain.EntryVersion, submit bool) (domain.Entry, error) {
	var result string
	err := s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		if err := s.Repo.LockEntry(ctx, id); err != nil {
			return err
		}
		e, a, active, err := s.ownEntry(ctx, actor, id)
		if err != nil {
			return err
		}
		v, fields := domain.NormalizeEntryVersion(in, active, s.today())
		s.checkFile(ctx, actor, &v, fields)
		if len(fields) == 0 && domain.WeekNoFor(active.StartDate, v.WorkDate) != e.WeekNo {
			fields["workDate"] = fmt.Sprintf("Keep the date inside week %d.", e.WeekNo)
		}
		if len(fields) > 0 {
			return domain.Validation(fields)
		}
		current := e.Current()
		now := s.Clock.Now()
		result = e.ID
		switch current.Status {
		case domain.EntryDraft, domain.EntryReturned:
			v.ID, v.Status, v.SubmittedAt = current.ID, current.Status, current.SubmittedAt
			if submit {
				v.Status, v.SubmittedAt = domain.EntryPending, &now
			}
			if err := s.Repo.UpdateVersion(ctx, v); err != nil {
				return err
			}
			if err := s.Repo.SetEntryState(ctx, e.ID, v.Status, current.No, v.SubmittedAt); err != nil {
				return err
			}
			if submit {
				return s.notifyOwner(ctx, a, e)
			}
			return nil
		case domain.EntryVerified:
			v.ID, v.EntryID, v.No, v.Status, v.SubmittedAt, v.CreatedAt = usecase.NewID(), e.ID, current.No+1, domain.EntryPending, &now, now
			if err := s.Repo.InsertVersion(ctx, v); err != nil {
				return err
			}
			if err := s.Repo.SetEntryState(ctx, e.ID, domain.EntryPending, v.No, &now); err != nil {
				return err
			}
			err := s.Audit.Append(ctx, domain.AuditEvent{
				ActorID: actor.UserID, ActorLabel: a.Student.Name, Action: "edited", SubjectType: "entry", SubjectID: e.ID,
				SubjectLabel: fmt.Sprintf("%s %s, week %d", e.Code, a.Student.Name, e.WeekNo),
				Meta:         map[string]any{"version": v.No},
			})
			if err != nil {
				return err
			}
			return s.notifyOwner(ctx, a, e)
		}
		return &domain.Error{Code: "invalid_transition", Message: "This entry is waiting for verification and cannot be edited now."}
	})
	if err != nil {
		return domain.Entry{}, err
	}
	return s.load(ctx, result)
}

func (s *Service) Submit(ctx context.Context, actor domain.Actor, id string) (domain.Entry, error) {
	err := s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		if err := s.Repo.LockEntry(ctx, id); err != nil {
			return err
		}
		e, a, _, err := s.ownEntry(ctx, actor, id)
		if err != nil {
			return err
		}
		current := e.Current()
		if current.Status != domain.EntryDraft && current.Status != domain.EntryReturned {
			return domain.ErrInvalidTransition
		}
		now := s.Clock.Now()
		current.Status, current.SubmittedAt = domain.EntryPending, &now
		if err := s.Repo.UpdateVersion(ctx, current); err != nil {
			return err
		}
		if err := s.Repo.SetEntryState(ctx, e.ID, domain.EntryPending, current.No, &now); err != nil {
			return err
		}
		return s.notifyOwner(ctx, a, e)
	})
	if err != nil {
		return domain.Entry{}, err
	}
	return s.load(ctx, id)
}

func (s *Service) Delete(ctx context.Context, actor domain.Actor, id string) error {
	e, err := s.Repo.GetEntry(ctx, id)
	if err != nil {
		return err
	}
	if e.StudentID != actor.UserID {
		return domain.ErrNotFound
	}
	if e.Status != domain.EntryDraft || len(e.Versions) != 1 {
		return &domain.Error{Code: "invalid_transition", Message: "Only drafts can be deleted."}
	}
	return s.Repo.DeleteEntry(ctx, id)
}

func (s *Service) Get(ctx context.Context, actor domain.Actor, id string) (domain.Entry, error) {
	e, err := s.Repo.GetEntry(ctx, id)
	if err != nil {
		return domain.Entry{}, err
	}
	a, err := s.Agreements.GetAgreement(ctx, e.AgreementID)
	if err != nil {
		return domain.Entry{}, err
	}
	if !a.Party(actor.UserID) {
		return domain.Entry{}, domain.ErrNotFound
	}
	e.Week = domain.WeekOf(domain.AgreementStart(a), e.WeekNo)
	return e, nil
}

type QueueItem struct {
	Entry       domain.Entry
	Agreement   domain.Agreement
	Role        domain.RoleDegree
	HoursPerWk  int
	WaitingDays int
}

type Queue struct {
	Items  []QueueItem
	Counts map[string]int
}

func (s *Service) Queue(ctx context.Context, actor domain.Actor, projectID, status string) (Queue, error) {
	if status == "" {
		status = domain.EntryPending
	}
	if status != domain.EntryPending && status != domain.EntryVerified && status != domain.EntryReturned {
		return Queue{}, domain.Validation(map[string]string{"status": "Choose pending, verified or returned."})
	}
	ids, err := s.Repo.QueueEntryIDs(ctx, actor.UserID, projectID, status)
	if err != nil {
		return Queue{}, err
	}
	entries, err := s.Repo.EntriesByID(ctx, ids)
	if err != nil {
		return Queue{}, err
	}
	counts, err := s.Repo.OwnerEntryCounts(ctx, actor.UserID, projectID)
	if err != nil {
		return Queue{}, err
	}
	agreements := map[string]domain.Agreement{}
	items := make([]QueueItem, 0, len(entries))
	for _, e := range entries {
		a, ok := agreements[e.AgreementID]
		if !ok {
			if a, err = s.Agreements.GetAgreement(ctx, e.AgreementID); err != nil {
				return Queue{}, err
			}
			agreements[e.AgreementID] = a
		}
		e.Week = domain.WeekOf(domain.AgreementStart(a), e.WeekNo)
		item := QueueItem{Entry: e, Agreement: a}
		if active, ok := a.Active(); ok {
			item.HoursPerWk = active.HoursPerWeek
			for _, r := range active.Roles {
				if r.Role == e.Current().Role {
					item.Role = r
				}
			}
		}
		if e.SubmittedAt != nil {
			item.WaitingDays = int(s.today().Sub(clock.Day(*e.SubmittedAt)).Hours() / 24)
		}
		items = append(items, item)
	}
	return Queue{Items: items, Counts: counts}, nil
}

func (s *Service) ownerEntry(ctx context.Context, actor domain.Actor, id string) (domain.Entry, domain.Agreement, error) {
	e, err := s.Repo.GetEntry(ctx, id)
	if err != nil {
		return domain.Entry{}, domain.Agreement{}, err
	}
	if e.StudentID == actor.UserID {
		return domain.Entry{}, domain.Agreement{}, domain.ErrCannotVerifyOwnEntry
	}
	a, err := s.Agreements.GetAgreement(ctx, e.AgreementID)
	if err != nil {
		return domain.Entry{}, domain.Agreement{}, err
	}
	if a.OwnerID != actor.UserID {
		return domain.Entry{}, domain.Agreement{}, domain.ErrNotFound
	}
	if e.Current().Status != domain.EntryPending {
		return domain.Entry{}, domain.Agreement{}, domain.ErrInvalidTransition
	}
	return e, a, nil
}

func (s *Service) Verify(ctx context.Context, actor domain.Actor, id string) (domain.Entry, error) {
	err := s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		if err := s.Repo.LockEntry(ctx, id); err != nil {
			return err
		}
		e, a, err := s.ownerEntry(ctx, actor, id)
		if err != nil {
			return err
		}
		active, ok := a.Active()
		if !ok {
			return domain.ErrAgreementNotActive
		}
		now := s.Clock.Now()
		v := e.Current()
		v.VerifiedBy, v.VerifierName, v.VerifiedAt = actor.UserID, a.Owner.Name, &now
		if v.FileID != "" && v.File == nil {
			f, err := s.Files.GetFile(ctx, v.FileID)
			if err != nil {
				return err
			}
			v.File = &f
		}
		bytes, err := canonical.Marshal(domain.EntryPayload(e, v, a, active.No, active.StartDate))
		if err != nil {
			return err
		}
		sig, err := s.Signer.Sign("entry", bytes)
		if err != nil {
			return err
		}
		sum := sha256.Sum256(bytes)
		v.Canonical, v.ContentHash = string(bytes), hex.EncodeToString(sum[:])
		v.SigEd25519, v.SigMLDSA, v.KeyIDEd25519, v.KeyIDMLDSA = sig.Ed25519, sig.MLDSA, sig.KeyIDEd25519, sig.KeyIDMLDSA
		if ok, err := s.Repo.MarkVerified(ctx, v); err != nil || !ok {
			if err != nil {
				return err
			}
			return domain.ErrInvalidTransition
		}
		if err := s.Repo.SetEntryState(ctx, e.ID, domain.EntryVerified, v.No, nil); err != nil {
			return err
		}
		label := fmt.Sprintf("%s %s, week %d", e.Code, a.Student.Name, e.WeekNo)
		for _, action := range []string{"verified", "signed"} {
			err := s.Audit.Append(ctx, domain.AuditEvent{
				ActorID: actor.UserID, ActorLabel: a.Owner.Name, Action: action,
				SubjectType: "entry", SubjectID: e.ID, SubjectLabel: label, Hash: v.ContentHash,
			})
			if err != nil {
				return err
			}
		}
		return s.Notify.Notify(ctx, domain.Notification{
			ID: usecase.NewID(), UserID: e.StudentID, Kind: "entry_verified", Tone: "ok",
			Title: fmt.Sprintf("Week %d verified and signed", e.WeekNo), Body: a.Project.Title, Link: "/student/portfolio",
		})
	})
	if err != nil {
		return domain.Entry{}, err
	}
	return s.load(ctx, id)
}

func (s *Service) Return(ctx context.Context, actor domain.Actor, id, note string) (domain.Entry, error) {
	note = strings.TrimSpace(note)
	if n := utf8.RuneCountInString(note); n < 3 || n > 500 {
		return domain.Entry{}, domain.Validation(map[string]string{"note": "Write 3 to 500 characters."})
	}
	err := s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		if err := s.Repo.LockEntry(ctx, id); err != nil {
			return err
		}
		e, a, err := s.ownerEntry(ctx, actor, id)
		if err != nil {
			return err
		}
		v := e.Current()
		if ok, err := s.Repo.MarkReturned(ctx, v.ID, actor.UserID, note, s.Clock.Now()); err != nil || !ok {
			if err != nil {
				return err
			}
			return domain.ErrInvalidTransition
		}
		if err := s.Repo.SetEntryState(ctx, e.ID, domain.EntryReturned, v.No, nil); err != nil {
			return err
		}
		err = s.Audit.Append(ctx, domain.AuditEvent{
			ActorID: actor.UserID, ActorLabel: a.Owner.Name, Action: "returned", SubjectType: "entry", SubjectID: e.ID,
			SubjectLabel: fmt.Sprintf("%s %s, week %d", e.Code, a.Student.Name, e.WeekNo),
		})
		if err != nil {
			return err
		}
		return s.Notify.Notify(ctx, domain.Notification{
			ID: usecase.NewID(), UserID: e.StudentID, Kind: "entry_returned", Tone: "warn",
			Title: fmt.Sprintf("Week %d was returned", e.WeekNo), Body: note, Link: "/student/logbook?entry=" + e.ID,
		})
	})
	if err != nil {
		return domain.Entry{}, err
	}
	return s.load(ctx, id)
}

type BulkResult struct {
	ID        string
	OK        bool
	ErrorCode string
}

func (s *Service) BulkVerify(ctx context.Context, actor domain.Actor, ids []string) ([]BulkResult, error) {
	if len(ids) == 0 || len(ids) > 50 {
		return nil, domain.Validation(map[string]string{"ids": "Choose 1 to 50 entries."})
	}
	out := make([]BulkResult, len(ids))
	for i, id := range ids {
		out[i] = BulkResult{ID: id, OK: true}
		if _, err := s.Verify(ctx, actor, id); err != nil {
			var de *domain.Error
			if !errors.As(err, &de) {
				return nil, err
			}
			out[i] = BulkResult{ID: id, ErrorCode: de.Code}
		}
	}
	return out, nil
}
