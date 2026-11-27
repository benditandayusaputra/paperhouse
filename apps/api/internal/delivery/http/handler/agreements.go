package handler

import (
	"time"

	"github.com/gofiber/fiber/v3"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/agreements"
)

type Agreements struct {
	Service *agreements.Service
	Clock   clock.Clock
}

type roleDegreeDTO struct {
	Role   string `json:"role"`
	Degree string `json:"degree"`
}

type agreementVersionDTO struct {
	VersionNo         int             `json:"versionNo"`
	Status            string          `json:"status"`
	Roles             []roleDegreeDTO `json:"roles"`
	HoursPerWeek      int             `json:"hoursPerWeek"`
	StartDate         string          `json:"startDate"`
	EndDate           string          `json:"endDate"`
	WeekCount         int             `json:"weekCount"`
	Recognition       recognitionDTO  `json:"recognition"`
	CreatedAt         time.Time       `json:"createdAt"`
	SentAt            *time.Time      `json:"sentAt,omitempty"`
	OwnerApprovedAt   *time.Time      `json:"ownerApprovedAt,omitempty"`
	StudentApprovedAt *time.Time      `json:"studentApprovedAt,omitempty"`
	ChangeNote        string          `json:"changeNote,omitempty"`
	ChangeRequestedAt *time.Time      `json:"changeRequestedAt,omitempty"`
	ContentHash       string          `json:"contentHash,omitempty"`
	SignedAt          *time.Time      `json:"signedAt,omitempty"`
}

func toVersion(v domain.AgreementVersion) agreementVersionDTO {
	roles := make([]roleDegreeDTO, len(v.Roles))
	for i, r := range v.Roles {
		roles[i] = roleDegreeDTO{Role: r.Role, Degree: r.Degree}
	}
	return agreementVersionDTO{
		VersionNo: v.No, Status: v.Status, Roles: roles, HoursPerWeek: v.HoursPerWeek,
		StartDate: v.StartDate.Format(domain.DateLayout), EndDate: v.EndDate.Format(domain.DateLayout), WeekCount: v.WeekCount(),
		Recognition: recognitionDTO{
			Acknowledgement: v.Recognition.Acknowledgement, CoauthorCondition: v.Recognition.CoauthorCondition,
			Certificate: v.Recognition.Certificate, Text: v.Recognition.Text(),
		},
		CreatedAt: v.CreatedAt.UTC(), SentAt: utc(v.SentAt), OwnerApprovedAt: utc(v.OwnerApprovedAt),
		StudentApprovedAt: utc(v.StudentApprovedAt), ChangeNote: v.ChangeNote, ChangeRequestedAt: utc(v.ChangeRequestedAt),
		ContentHash: v.ContentHash, SignedAt: utc(v.SignedAt),
	}
}

type agreementSummaryDTO struct {
	ID               string               `json:"id"`
	Code             string               `json:"code"`
	Status           string               `json:"status"`
	ActiveVersionNo  *int                 `json:"activeVersionNo"`
	PendingVersionNo *int                 `json:"pendingVersionNo"`
	Project          projectRefDTO        `json:"project"`
	NeedTitle        string               `json:"needTitle"`
	Owner            personDTO            `json:"owner"`
	Student          personDTO            `json:"student"`
	ActiveVersion    *agreementVersionDTO `json:"activeVersion,omitempty"`
	WeekNo           int                  `json:"weekNo,omitempty"`
	WeekCount        int                  `json:"weekCount,omitempty"`
}

func (h Agreements) summary(a domain.Agreement) agreementSummaryDTO {
	out := agreementSummaryDTO{
		ID: a.ID, Code: a.Code, Status: a.Status, ActiveVersionNo: a.ActiveVersionNo,
		Project:   projectRefDTO{ID: a.ProjectID, Slug: a.Project.Slug, Title: a.Project.Title},
		NeedTitle: a.NeedTitle, Owner: toPerson(a.Owner), Student: toPerson(a.Student),
	}
	if latest := a.Latest(); latest.Status != domain.VersionApproved && latest.Status != domain.VersionSuperseded {
		out.PendingVersionNo = &latest.No
	}
	if active, ok := a.Active(); ok {
		dto := toVersion(active)
		out.ActiveVersion = &dto
		out.WeekCount = active.WeekCount()
		today := clock.Day(h.Clock.Now())
		if !today.Before(active.StartDate) {
			out.WeekNo = min(int(today.Sub(active.StartDate).Hours()/24)/7+1, out.WeekCount)
		}
	}
	return out
}

type agreementChangeDTO struct {
	Field  string `json:"field"`
	Label  string `json:"label"`
	Before string `json:"before"`
	After  string `json:"after"`
}

func (h Agreements) full(a domain.Agreement) fiber.Map {
	versions := make([]agreementVersionDTO, len(a.Versions))
	for i, v := range a.Versions {
		versions[i] = toVersion(v)
	}
	changes := []agreementChangeDTO{}
	if len(a.Versions) > 1 {
		for _, c := range domain.AgreementDiff(a.Versions[1], a.Versions[0]) {
			changes = append(changes, agreementChangeDTO{Field: c.Field, Label: c.Label, Before: c.Before, After: c.After})
		}
	}
	s := h.summary(a)
	out := fiber.Map{
		"id": s.ID, "code": s.Code, "status": s.Status, "activeVersionNo": s.ActiveVersionNo, "pendingVersionNo": s.PendingVersionNo,
		"project": s.Project, "needTitle": s.NeedTitle, "owner": s.Owner, "student": s.Student,
		"versions": versions, "latestChanges": changes,
	}
	if s.ActiveVersion != nil {
		out["activeVersion"] = s.ActiveVersion
		out["weekCount"] = s.WeekCount
		if s.WeekNo > 0 {
			out["weekNo"] = s.WeekNo
		}
		active, _ := a.Active()
		out["firstLogDue"] = domain.FirstFridayOnOrAfter(active.StartDate).Format(domain.DateLayout)
	}
	return out
}

func (h Agreements) List(c fiber.Ctx) error {
	as := c.Query("as")
	actor := ActorOf(c)
	if (as != domain.CapStudent && as != domain.CapOwner) || !actor.Caps.Has(as) {
		return domain.ErrForbidden
	}
	list, err := h.Service.List(c.Context(), actor, as == domain.CapOwner)
	if err != nil {
		return err
	}
	out := make([]agreementSummaryDTO, len(list))
	for i, a := range list {
		out[i] = h.summary(a)
	}
	return Data(c, fiber.StatusOK, out)
}

func (h Agreements) Get(c fiber.Ctx) error {
	id, err := idParam(c, "agreementId")
	if err != nil {
		return err
	}
	a, err := h.Service.Get(c.Context(), ActorOf(c), id)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, h.full(a))
}

func (h Agreements) respond(c fiber.Ctx, a domain.Agreement, err error) error {
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, h.full(a))
}

func (h Agreements) SaveDraft(c fiber.Ctx) error {
	id, err := idParam(c, "agreementId")
	if err != nil {
		return err
	}
	var in struct {
		Roles        []roleDegreeDTO `json:"roles"`
		HoursPerWeek int             `json:"hoursPerWeek"`
		StartDate    *string         `json:"startDate"`
		EndDate      *string         `json:"endDate"`
		Recognition  recognitionDTO  `json:"recognition"`
	}
	if err := bind(c, &in); err != nil {
		return err
	}
	fields := map[string]string{}
	v := domain.AgreementVersion{
		HoursPerWeek: in.HoursPerWeek,
		Recognition: domain.Recognition{
			Acknowledgement: in.Recognition.Acknowledgement, CoauthorCondition: in.Recognition.CoauthorCondition,
			Certificate: in.Recognition.Certificate,
		},
	}
	if d := parseDate(in.StartDate, "startDate", fields); d != nil {
		v.StartDate = *d
	}
	if d := parseDate(in.EndDate, "endDate", fields); d != nil {
		v.EndDate = *d
	}
	if len(fields) > 0 {
		return domain.Validation(fields)
	}
	for _, r := range in.Roles {
		v.Roles = append(v.Roles, domain.RoleDegree{Role: r.Role, Degree: r.Degree})
	}
	a, err := h.Service.SaveDraft(c.Context(), ActorOf(c), id, v)
	return h.respond(c, a, err)
}

type versionRef struct {
	Version int    `json:"version"`
	Note    string `json:"note"`
}

func (h Agreements) versionAction(c fiber.Ctx, run func(id string, in versionRef) (domain.Agreement, error)) error {
	id, err := idParam(c, "agreementId")
	if err != nil {
		return err
	}
	var in versionRef
	if err := bind(c, &in); err != nil {
		return err
	}
	if in.Version < 1 {
		return domain.Validation(map[string]string{"version": "Choose a version."})
	}
	a, err := run(id, in)
	return h.respond(c, a, err)
}

func (h Agreements) Send(c fiber.Ctx) error {
	return h.versionAction(c, func(id string, in versionRef) (domain.Agreement, error) {
		return h.Service.Send(c.Context(), ActorOf(c), id, in.Version)
	})
}

func (h Agreements) Approve(c fiber.Ctx) error {
	return h.versionAction(c, func(id string, in versionRef) (domain.Agreement, error) {
		return h.Service.Approve(c.Context(), ActorOf(c), id, in.Version)
	})
}

func (h Agreements) RequestChange(c fiber.Ctx) error {
	return h.versionAction(c, func(id string, in versionRef) (domain.Agreement, error) {
		return h.Service.RequestChange(c.Context(), ActorOf(c), id, in.Version, in.Note)
	})
}
