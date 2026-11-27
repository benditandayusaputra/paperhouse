package portfolio

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"slices"
	"time"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/canonical"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/signer"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase"
)

type Repository interface {
	EnsurePortfolio(ctx context.Context, id, studentID string) (string, error)
	PublicEntryIDs(ctx context.Context, portfolioID string) ([]string, error)
	ReplacePublicEntries(ctx context.Context, portfolioID string, entryIDs []string) error
	LatestLink(ctx context.Context, portfolioID string) (*domain.PortfolioLink, error)
	LinkBySlug(ctx context.Context, slug string) (*domain.PortfolioLink, error)
	CreateLink(ctx context.Context, l domain.PortfolioLink) error
	RevokeLink(ctx context.Context, id string, at time.Time) (bool, error)
	InsertSnapshot(ctx context.Context, s domain.Snapshot) error
	LatestSnapshot(ctx context.Context, linkID string) (*domain.Snapshot, error)
}

type Entries interface {
	ListStudentEntries(ctx context.Context, studentID string) ([]domain.Entry, error)
	EntriesByID(ctx context.Context, ids []string) ([]domain.Entry, error)
}

type Agreements interface {
	GetAgreement(ctx context.Context, id string) (domain.Agreement, error)
}

type Users interface {
	Get(ctx context.Context, id string) (domain.User, error)
}

type Keys interface {
	ListKeys(ctx context.Context) ([]domain.SigningKey, error)
}

type Audit interface {
	Append(ctx context.Context, e domain.AuditEvent) error
}

type Signer interface {
	Sign(kind string, canonical []byte) (signer.Signature, error)
}

type Service struct {
	Repo       Repository
	Entries    Entries
	Agreements Agreements
	Users      Users
	Keys       Keys
	Audit      Audit
	Signer     Signer
	Tx         usecase.TxManager
	Clock      clock.Clock
	BaseURL    string
	NewSlug    func(name string) string
}

func (s *Service) VerifyURL(slug string) string { return s.BaseURL + "/verify/" + slug }
func (s *Service) PublicURL(slug string) string { return s.BaseURL + "/p/" + slug }

type ManagerEntry struct {
	Entry        domain.Entry
	ProjectTitle string
}

type Manager struct {
	Student  domain.User
	Link     *domain.PortfolioLink
	Status   string
	Snapshot *domain.Snapshot
	Entries  []ManagerEntry
	Preview  domain.PortfolioPayload
}

type built struct {
	payload domain.PortfolioPayload
	bytes   []byte
	hash    string
}

func (s *Service) build(ctx context.Context, student domain.User, entryIDs []string, slug string, signedAt time.Time) (built, error) {
	entries, err := s.Entries.EntriesByID(ctx, entryIDs)
	if err != nil {
		return built{}, err
	}
	agreements := map[string]domain.Agreement{}
	items := make([]domain.PortfolioItem, 0, len(entries))
	for _, e := range entries {
		if e.StudentID != student.ID {
			continue
		}
		a, ok := agreements[e.AgreementID]
		if !ok {
			if a, err = s.Agreements.GetAgreement(ctx, e.AgreementID); err != nil {
				return built{}, err
			}
			agreements[e.AgreementID] = a
		}
		items = append(items, domain.PortfolioItem{Entry: e, Agreement: a})
	}
	payload := domain.BuildPortfolioPayload(student, items, slug, signedAt)
	bytes, err := canonical.Marshal(payload)
	if err != nil {
		return built{}, err
	}
	sum := sha256.Sum256(bytes)
	return built{payload: payload, bytes: bytes, hash: hex.EncodeToString(sum[:])}, nil
}

func (s *Service) Manager(ctx context.Context, actor domain.Actor) (Manager, error) {
	student, err := s.Users.Get(ctx, actor.UserID)
	if err != nil {
		return Manager{}, err
	}
	pid, err := s.Repo.EnsurePortfolio(ctx, usecase.NewID(), actor.UserID)
	if err != nil {
		return Manager{}, err
	}
	public, err := s.Repo.PublicEntryIDs(ctx, pid)
	if err != nil {
		return Manager{}, err
	}
	all, err := s.Entries.ListStudentEntries(ctx, actor.UserID)
	if err != nil {
		return Manager{}, err
	}
	agreements := map[string]domain.Agreement{}
	m := Manager{Student: student, Status: "never_signed"}
	for _, e := range all {
		a, ok := agreements[e.AgreementID]
		if !ok {
			if a, err = s.Agreements.GetAgreement(ctx, e.AgreementID); err != nil {
				return Manager{}, err
			}
			agreements[e.AgreementID] = a
		}
		e.Week = domain.WeekOf(domain.AgreementStart(a), e.WeekNo)
		m.Entries = append(m.Entries, ManagerEntry{Entry: e, ProjectTitle: a.Project.Title})
	}
	if m.Link, err = s.Repo.LatestLink(ctx, pid); err != nil {
		return Manager{}, err
	}
	slug, signedAt := "", s.Clock.Now()
	if m.Link != nil {
		slug = m.Link.Slug
		if m.Snapshot, err = s.Repo.LatestSnapshot(ctx, m.Link.ID); err != nil {
			return Manager{}, err
		}
		if m.Snapshot != nil {
			signedAt = m.Snapshot.SignedAt
		}
	}
	current, err := s.build(ctx, student, public, slug, signedAt)
	if err != nil {
		return Manager{}, err
	}
	m.Preview = current.payload
	switch {
	case m.Link != nil && m.Link.Status == domain.LinkRevoked:
		m.Status = "revoked"
	case m.Snapshot != nil && m.Snapshot.ContentHash == current.hash:
		m.Status = "up_to_date"
	case m.Snapshot != nil:
		m.Status = "needs_resign"
	}
	return m, nil
}

func (s *Service) SetPublicEntries(ctx context.Context, actor domain.Actor, ids []string) (Manager, error) {
	if len(ids) > 200 {
		return Manager{}, domain.Validation(map[string]string{"entryIds": "Choose up to 200 entries."})
	}
	entries, err := s.Entries.EntriesByID(ctx, ids)
	if err != nil {
		return Manager{}, err
	}
	if len(entries) != len(slices.Compact(slices.Sorted(slices.Values(ids)))) {
		return Manager{}, domain.Validation(map[string]string{"entryIds": "Choose your own verified entries."})
	}
	for _, e := range entries {
		if e.StudentID != actor.UserID || e.Status != domain.EntryVerified {
			return Manager{}, domain.Validation(map[string]string{"entryIds": "Only verified entries can be public."})
		}
	}
	err = s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		pid, err := s.Repo.EnsurePortfolio(ctx, usecase.NewID(), actor.UserID)
		if err != nil {
			return err
		}
		return s.Repo.ReplacePublicEntries(ctx, pid, slices.Compact(slices.Sorted(slices.Values(ids))))
	})
	if err != nil {
		return Manager{}, err
	}
	return s.Manager(ctx, actor)
}

func (s *Service) Sign(ctx context.Context, actor domain.Actor) (Manager, error) {
	err := s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		student, err := s.Users.Get(ctx, actor.UserID)
		if err != nil {
			return err
		}
		if student.Privacy.PortfolioMode == domain.PortfolioNever {
			return domain.ErrPortfolioModeNever
		}
		pid, err := s.Repo.EnsurePortfolio(ctx, usecase.NewID(), actor.UserID)
		if err != nil {
			return err
		}
		public, err := s.Repo.PublicEntryIDs(ctx, pid)
		if err != nil {
			return err
		}
		if len(public) == 0 {
			return domain.ErrPortfolioEmpty
		}
		entries, err := s.Entries.EntriesByID(ctx, public)
		if err != nil {
			return err
		}
		for _, e := range entries {
			if e.Status != domain.EntryVerified {
				return domain.ErrPortfolioUnverified
			}
		}
		now := s.Clock.Now().Truncate(time.Second)
		link, err := s.Repo.LatestLink(ctx, pid)
		if err != nil {
			return err
		}
		if link == nil || link.Status != domain.LinkActive {
			newSlug := s.NewSlug
			if newSlug == nil {
				newSlug = domain.PortfolioSlug
			}
			link = &domain.PortfolioLink{ID: usecase.NewID(), PortfolioID: pid, Slug: newSlug(student.Name), CreatedAt: now}
			if err := s.Repo.CreateLink(ctx, *link); err != nil {
				return err
			}
		}
		b, err := s.build(ctx, student, public, link.Slug, now)
		if err != nil {
			return err
		}
		sig, err := s.Signer.Sign("portfolio", b.bytes)
		if err != nil {
			return err
		}
		err = s.Repo.InsertSnapshot(ctx, domain.Snapshot{
			ID: usecase.NewID(), LinkID: link.ID, Canonical: string(b.bytes), ContentHash: b.hash,
			SigEd25519: sig.Ed25519, SigMLDSA: sig.MLDSA, KeyIDEd25519: sig.KeyIDEd25519, KeyIDMLDSA: sig.KeyIDMLDSA,
			EntryCount: b.payload.Totals.Entries, TotalMinutes: b.payload.Totals.Minutes, SignedAt: now,
		})
		if err != nil {
			return err
		}
		return s.Audit.Append(ctx, domain.AuditEvent{
			ActorID: actor.UserID, ActorLabel: student.Name, Action: "signed", SubjectType: "portfolio",
			SubjectID: link.Slug, SubjectLabel: student.Name + " portfolio", Hash: b.hash,
		})
	})
	if err != nil {
		return Manager{}, err
	}
	return s.Manager(ctx, actor)
}

func (s *Service) activeLink(ctx context.Context, actor domain.Actor) (*domain.PortfolioLink, domain.User, error) {
	student, err := s.Users.Get(ctx, actor.UserID)
	if err != nil {
		return nil, domain.User{}, err
	}
	pid, err := s.Repo.EnsurePortfolio(ctx, usecase.NewID(), actor.UserID)
	if err != nil {
		return nil, domain.User{}, err
	}
	link, err := s.Repo.LatestLink(ctx, pid)
	if err != nil {
		return nil, domain.User{}, err
	}
	if link == nil || link.Status != domain.LinkActive {
		return nil, domain.User{}, &domain.Error{Code: "invalid_transition", Message: "You have no active public link. Sign your portfolio first."}
	}
	return link, student, nil
}

func (s *Service) Revoke(ctx context.Context, actor domain.Actor) (Manager, error) {
	err := s.Tx.WithinTx(ctx, func(ctx context.Context) error {
		link, student, err := s.activeLink(ctx, actor)
		if err != nil {
			return err
		}
		if ok, err := s.Repo.RevokeLink(ctx, link.ID, s.Clock.Now()); err != nil || !ok {
			if err != nil {
				return err
			}
			return domain.ErrInvalidTransition
		}
		return s.Audit.Append(ctx, domain.AuditEvent{
			ActorID: actor.UserID, ActorLabel: student.Name, Action: "revoked", SubjectType: "portfolio",
			SubjectID: link.Slug, SubjectLabel: student.Name + " portfolio",
		})
	})
	if err != nil {
		return Manager{}, err
	}
	return s.Manager(ctx, actor)
}

func (s *Service) ActiveSlug(ctx context.Context, actor domain.Actor) (string, error) {
	link, _, err := s.activeLink(ctx, actor)
	if err != nil {
		return "", err
	}
	return link.Slug, nil
}

func (s *Service) PublicSlug(ctx context.Context, slug string) error {
	link, err := s.Repo.LinkBySlug(ctx, slug)
	if err != nil {
		return err
	}
	if link == nil || link.Status != domain.LinkActive {
		return domain.ErrNotFound
	}
	return nil
}

type Check struct {
	Key, Result, Title, Detail string
}

type Verification struct {
	Status      string
	Link        domain.PortfolioLink
	Snapshot    *domain.Snapshot
	Signed      domain.PortfolioPayload
	Diff        []domain.VerifyDiff
	CurrentHash string
	ChangedAt   *time.Time
	Keys        []domain.SigningKey
	CheckedAt   time.Time
}

func (s *Service) Verify(ctx context.Context, slug string) (Verification, error) {
	link, err := s.Repo.LinkBySlug(ctx, slug)
	if err != nil {
		return Verification{}, err
	}
	if link == nil {
		return Verification{}, domain.ErrNotFound
	}
	v := Verification{Link: *link, CheckedAt: s.Clock.Now()}
	if link.Status == domain.LinkRevoked {
		v.Status = domain.VerifyRevoked
		return v, nil
	}
	snap, err := s.Repo.LatestSnapshot(ctx, link.ID)
	if err != nil {
		return Verification{}, err
	}
	if snap == nil {
		return Verification{}, domain.ErrNotFound
	}
	v.Snapshot = snap
	_ = json.Unmarshal([]byte(snap.Canonical), &v.Signed)

	keys, err := s.Keys.ListKeys(ctx)
	if err != nil {
		return Verification{}, err
	}
	ring := map[string]signer.PublicKey{}
	for _, k := range keys {
		ring[k.KeyID] = signer.PublicKey{KeyID: k.KeyID, Algorithm: k.Algorithm, Bytes: k.PublicKey, Fingerprint: k.Fingerprint}
		if k.KeyID == snap.KeyIDEd25519 || k.KeyID == snap.KeyIDMLDSA {
			v.Keys = append(v.Keys, k)
		}
	}
	sig := signer.Signature{KeyIDEd25519: snap.KeyIDEd25519, Ed25519: snap.SigEd25519, KeyIDMLDSA: snap.KeyIDMLDSA, MLDSA: snap.SigMLDSA}

	student, err := s.Users.Get(ctx, link.StudentID)
	if err != nil {
		return Verification{}, err
	}
	public, err := s.Repo.PublicEntryIDs(ctx, link.PortfolioID)
	if err != nil {
		return Verification{}, err
	}
	current, err := s.build(ctx, student, public, link.Slug, snap.SignedAt)
	if err != nil {
		return Verification{}, err
	}
	v.CurrentHash = current.hash
	snapSum := sha256.Sum256([]byte(snap.Canonical))
	sigOnCurrent := signer.VerifyBoth(ring, "portfolio", current.bytes, sig) == nil
	sigOnSnapshot := hex.EncodeToString(snapSum[:]) == snap.ContentHash &&
		signer.VerifyBoth(ring, "portfolio", []byte(snap.Canonical), sig) == nil
	switch {
	case !sigOnSnapshot:
		v.Status = domain.VerifyInvalidSignature
	case sigOnCurrent:
		v.Status = domain.VerifyValid
	default:
		v.Status = domain.VerifyChanged
		v.Diff = domain.PortfolioDiff(snap.Canonical, string(current.bytes))
		v.ChangedAt = latestChange(ctx, s, public, snap.SignedAt)
	}
	return v, nil
}

func latestChange(ctx context.Context, s *Service, ids []string, since time.Time) *time.Time {
	entries, err := s.Entries.EntriesByID(ctx, ids)
	if err != nil {
		return nil
	}
	var latest *time.Time
	for _, e := range entries {
		for _, v := range e.Versions {
			if v.CreatedAt.After(since) && (latest == nil || v.CreatedAt.After(*latest)) {
				at := v.CreatedAt
				latest = &at
			}
		}
	}
	return latest
}
