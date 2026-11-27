package agreements

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"strings"
	"time"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/canonical"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/signer"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase"
)

type Repository interface {
	GetAgreement(ctx context.Context, id string) (domain.Agreement, error)
	ListAgreements(ctx context.Context, userID string, asOwner bool) ([]domain.Agreement, error)
	LockAgreement(ctx context.Context, id string) error
	CreateVersion(ctx context.Context, v domain.AgreementVersion) error
	UpdateDraft(ctx context.Context, v domain.AgreementVersion) (bool, error)
	MarkSent(ctx context.Context, versionID string, at time.Time) (bool, error)
	MarkApproved(ctx context.Context, v domain.AgreementVersion) (bool, error)
	MarkChangeRequested(ctx context.Context, versionID, note string, at time.Time) (bool, error)
	SetState(ctx context.Context, id, status string, active, pending *int) error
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
	Repo   Repository
	Notify Notifier
	Audit  Audit
	Signer Signer
	Tx     usecase.TxManager
	Clock  clock.Clock
}

func (s *Service) today() time.Time { return clock.Day(s.Clock.Now()) }

func (s *Service) party(ctx context.Context, actor domain.Actor, id string) (domain.Agreement, error) {
	a, err := s.Repo.GetAgreement(ctx, id)
	if err != nil {
		return domain.Agreement{}, err
	}
	if !a.Party(actor.UserID) {
		return domain.Agreement{}, domain.ErrNotFound
	}
	a.Status = a.DerivedStatus(s.today())
	return a, nil
}

func (s *Service) Get(ctx context.Context, actor domain.Actor, id string) (domain.Agreement, error) {
	return s.party(ctx, actor, id)
}

func (s *Service) List(ctx context.Context, actor domain.Actor, asOwner bool) ([]domain.Agreement, error) {
	list, err := s.Repo.ListAgreements(ctx, actor.UserID, asOwner)
	for i := range list {
		list[i].Status = list[i].DerivedStatus(s.today())
	}
	return list, err
}

func (s *Service) mutate(ctx context.Context, actor domain.Actor, id string, asOwner bool, fn func(ctx context.Context, a domain.Agreement) error) (domain.Agreement, error) {
	err := s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		if err := s.Repo.LockAgreement(ctx, id); err != nil {
			return err
		}
		a, err := s.party(ctx, actor, id)
		if err != nil {
			return err
		}
		if (asOwner && a.OwnerID != actor.UserID) || (!asOwner && a.StudentID != actor.UserID) {
			return domain.ErrForbidden
		}
		if err := fn(ctx, a); err != nil {
			return err
		}
		updated, err := s.Repo.GetAgreement(ctx, id)
		if err != nil {
			return err
		}
		var pending *int
		if latest := updated.Latest(); latest.Status != domain.VersionApproved && latest.Status != domain.VersionSuperseded {
			pending = &latest.No
		}
		return s.Repo.SetState(ctx, id, updated.DerivedStatus(s.today()), updated.ActiveVersionNo, pending)
	})
	if err != nil {
		return domain.Agreement{}, err
	}
	return s.party(ctx, actor, id)
}

func (s *Service) SaveDraft(ctx context.Context, actor domain.Actor, id string, in domain.AgreementVersion) (domain.Agreement, error) {
	in, fields := domain.NormalizeAgreementVersion(in)
	if len(fields) > 0 {
		return domain.Agreement{}, domain.Validation(fields)
	}
	return s.mutate(ctx, actor, id, true, func(ctx context.Context, a domain.Agreement) error {
		latest := a.Latest()
		switch latest.Status {
		case domain.VersionDraft:
			in.ID = latest.ID
			ok, err := s.Repo.UpdateDraft(ctx, in)
			if err == nil && !ok {
				return domain.ErrVersionConflict
			}
			return err
		case domain.VersionChangeRequested, domain.VersionApproved:
			in.ID = usecase.NewID()
			in.AgreementID = a.ID
			in.No = latest.No + 1
			in.CreatedBy = actor.UserID
			in.CreatedAt = s.Clock.Now()
			return s.Repo.CreateVersion(ctx, in)
		}
		return &domain.Error{Code: "invalid_transition", Message: "The student is reviewing this version. Wait for their answer before editing."}
	})
}

func (s *Service) latestIs(a domain.Agreement, no int, status string) (domain.AgreementVersion, error) {
	latest := a.Latest()
	if latest.No != no {
		return domain.AgreementVersion{}, domain.ErrVersionConflict
	}
	if latest.Status != status {
		return domain.AgreementVersion{}, domain.ErrInvalidTransition
	}
	return latest, nil
}

func (s *Service) Send(ctx context.Context, actor domain.Actor, id string, no int) (domain.Agreement, error) {
	return s.mutate(ctx, actor, id, true, func(ctx context.Context, a domain.Agreement) error {
		v, err := s.latestIs(a, no, domain.VersionDraft)
		if err != nil {
			return err
		}
		if ok, err := s.Repo.MarkSent(ctx, v.ID, s.Clock.Now()); err != nil || !ok {
			return firstErr(err, domain.ErrVersionConflict)
		}
		return s.Notify.Notify(ctx, domain.Notification{
			ID: usecase.NewID(), UserID: a.StudentID, Kind: "agreement_ready", Tone: "info",
			Title: fmt.Sprintf("Agreement version %d is ready", v.No), Body: a.Project.Title,
			Link: "/student/agreements/" + a.ID,
		})
	})
}

func (s *Service) Approve(ctx context.Context, actor domain.Actor, id string, no int) (domain.Agreement, error) {
	return s.mutate(ctx, actor, id, false, func(ctx context.Context, a domain.Agreement) error {
		v, err := s.latestIs(a, no, domain.VersionSent)
		if err != nil {
			return err
		}
		now := s.Clock.Now()
		v.StudentApprovedAt = &now
		bytes, err := canonical.Marshal(domain.AgreementPayload(a, v))
		if err != nil {
			return err
		}
		sig, err := s.Signer.Sign("agreement", bytes)
		if err != nil {
			return err
		}
		sum := sha256.Sum256(bytes)
		v.Canonical, v.ContentHash = string(bytes), hex.EncodeToString(sum[:])
		v.SigEd25519, v.SigMLDSA, v.KeyIDEd25519, v.KeyIDMLDSA = sig.Ed25519, sig.MLDSA, sig.KeyIDEd25519, sig.KeyIDMLDSA
		v.SignedAt = &now
		if ok, err := s.Repo.MarkApproved(ctx, v); err != nil || !ok {
			return firstErr(err, domain.ErrVersionConflict)
		}
		if err := s.Repo.SetState(ctx, a.ID, domain.AgreementActive, &v.No, nil); err != nil {
			return err
		}
		label := fmt.Sprintf("%s v%d", a.Code, v.No)
		for _, action := range []string{"approved", "signed"} {
			err := s.Audit.Append(ctx, domain.AuditEvent{
				ActorID: actor.UserID, ActorLabel: a.Student.Name, Action: action,
				SubjectType: "agreement", SubjectID: a.ID, SubjectLabel: label, Hash: v.ContentHash,
			})
			if err != nil {
				return err
			}
		}
		return s.Notify.Notify(ctx, domain.Notification{
			ID: usecase.NewID(), UserID: a.OwnerID, Kind: "agreement_approved", Tone: "ok",
			Title: fmt.Sprintf("Agreement version %d approved", v.No), Body: a.Student.Name + ", " + a.Project.Title,
			Link: "/owner/agreements/" + a.ID,
		})
	})
}

func (s *Service) RequestChange(ctx context.Context, actor domain.Actor, id string, no int, note string) (domain.Agreement, error) {
	note = strings.TrimSpace(note)
	if !domain.ValidChangeNote(note) {
		return domain.Agreement{}, domain.Validation(map[string]string{"note": "Write 10 to 500 characters."})
	}
	return s.mutate(ctx, actor, id, false, func(ctx context.Context, a domain.Agreement) error {
		v, err := s.latestIs(a, no, domain.VersionSent)
		if err != nil {
			return err
		}
		if ok, err := s.Repo.MarkChangeRequested(ctx, v.ID, note, s.Clock.Now()); err != nil || !ok {
			return firstErr(err, domain.ErrVersionConflict)
		}
		err = s.Audit.Append(ctx, domain.AuditEvent{
			ActorID: actor.UserID, ActorLabel: a.Student.Name, Action: "change_requested",
			SubjectType: "agreement", SubjectID: a.ID, SubjectLabel: fmt.Sprintf("%s v%d", a.Code, v.No),
		})
		if err != nil {
			return err
		}
		return s.Notify.Notify(ctx, domain.Notification{
			ID: usecase.NewID(), UserID: a.OwnerID, Kind: "agreement_change_requested", Tone: "warn",
			Title: a.Student.Name + " requested a change", Body: note, Link: "/owner/agreements/" + a.ID,
		})
	})
}

func firstErr(err, fallback error) error {
	if err != nil {
		return err
	}
	return fallback
}
