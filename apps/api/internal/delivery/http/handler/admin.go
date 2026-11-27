package handler

import (
	"bytes"
	"encoding/csv"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v3"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/admin"
)

type Admin struct {
	Service *admin.Service
	Clock   clock.Clock
}

type campusDomainDTO struct {
	Domain    string    `json:"domain"`
	Audience  string    `json:"audience"`
	AddedBy   string    `json:"addedBy,omitempty"`
	UserCount int       `json:"userCount"`
	CreatedAt time.Time `json:"createdAt"`
}

func toCampusDomain(d domain.CampusDomain) campusDomainDTO {
	return campusDomainDTO{Domain: d.Domain, Audience: d.Audience, AddedBy: d.AddedBy, UserCount: d.UserCount, CreatedAt: d.CreatedAt.UTC()}
}

func (h Admin) Domains(c fiber.Ctx) error {
	list, err := h.Service.Domains(c.Context())
	if err != nil {
		return err
	}
	out := make([]campusDomainDTO, len(list))
	for i, d := range list {
		out[i] = toCampusDomain(d)
	}
	return Data(c, fiber.StatusOK, out)
}

func (h Admin) AddDomain(c fiber.Ctx) error {
	var in struct {
		Domain   string `json:"domain"`
		Audience string `json:"audience"`
	}
	if err := bind(c, &in); err != nil {
		return err
	}
	d, err := h.Service.AddDomain(c.Context(), ActorOf(c), in.Domain, in.Audience)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusCreated, toCampusDomain(d))
}

func (h Admin) RemoveDomain(c fiber.Ctx) error {
	var in struct {
		Confirm string `json:"confirm"`
	}
	if err := bind(c, &in); err != nil {
		return err
	}
	if err := h.Service.RemoveDomain(c.Context(), ActorOf(c), c.Params("domain"), in.Confirm); err != nil {
		return err
	}
	return c.SendStatus(fiber.StatusNoContent)
}

type blockedDTO struct {
	Domain        string `json:"domain"`
	Attempts      int    `json:"attempts"`
	LastAttemptOn string `json:"lastAttemptOn"`
}

func (h Admin) Blocked(c fiber.Ctx) error {
	days := 7
	if raw := c.Query("days"); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil {
			return domain.Validation(map[string]string{"days": "Choose 1 to 90 days."})
		}
		days = n
	}
	list, err := h.Service.Blocked(c.Context(), days)
	if err != nil {
		return err
	}
	out := make([]blockedDTO, len(list))
	for i, b := range list {
		out[i] = blockedDTO{Domain: b.Domain, Attempts: b.Attempts, LastAttemptOn: b.LastDay.Format(domain.DateLayout)}
	}
	return Data(c, fiber.StatusOK, out)
}

type adminUserDTO struct {
	ID                string          `json:"id"`
	Name              string          `json:"name"`
	Email             string          `json:"email"`
	Capabilities      capabilitiesDTO `json:"capabilities"`
	DeletionRequested bool            `json:"deletionRequested"`
	AvatarURL         string          `json:"avatarUrl,omitempty"`
	CreatedAt         time.Time       `json:"createdAt"`
}

func (h Admin) Users(c fiber.Ctx) error {
	page := pageParams(c)
	p, err := h.Service.ListUsers(c.Context(), c.Query("q"), page)
	if err != nil {
		return err
	}
	out := make([]adminUserDTO, len(p.Items))
	for i, u := range p.Items {
		out[i] = adminUserDTO{ID: u.ID, Name: u.Name, Email: u.Email, DeletionRequested: u.DeletionRequested, CreatedAt: u.CreatedAt.UTC(), AvatarURL: avatarURL(u.AvatarFileID),
			Capabilities: capabilitiesDTO{Student: u.Caps.Student, Owner: u.Caps.Owner, Admin: u.Caps.Admin}}
	}
	return List(c, out, page, p.Total)
}

type auditDTO struct {
	ID           int64     `json:"id"`
	At           time.Time `json:"at"`
	ActorLabel   string    `json:"actorLabel"`
	Action       string    `json:"action"`
	SubjectType  string    `json:"subjectType"`
	SubjectID    string    `json:"subjectId"`
	SubjectLabel string    `json:"subjectLabel"`
	Hash         string    `json:"hash,omitempty"`
}

func auditFilter(c fiber.Ctx) (domain.AuditFilter, error) {
	fields := map[string]string{}
	f := domain.AuditFilter{Query: c.Query("q")}
	for _, a := range strings.Split(c.Query("action"), ",") {
		if a = strings.TrimSpace(a); a != "" {
			f.Actions = append(f.Actions, a)
		}
	}
	if raw := c.Query("actorId"); raw != "" {
		id, err := parseUUID(raw)
		if err != nil {
			fields["actorId"] = "Unknown actor."
		}
		f.ActorID = id
	}
	from, to := c.Query("from"), c.Query("to")
	f.From = parseDate(&from, "from", fields)
	f.To = parseDate(&to, "to", fields)
	if len(fields) > 0 {
		return f, domain.Validation(fields)
	}
	return f, nil
}

func (h Admin) Audit(c fiber.Ctx) error {
	f, err := auditFilter(c)
	if err != nil {
		return err
	}
	page := pageParams(c)
	p, err := h.Service.AuditLog(c.Context(), f, page)
	if err != nil {
		return err
	}
	out := make([]auditDTO, len(p.Items))
	for i, a := range p.Items {
		out[i] = auditDTO{ID: a.ID, At: a.At.UTC(), ActorLabel: a.ActorLabel, Action: a.Action, SubjectType: a.SubjectType,
			SubjectID: a.SubjectID, SubjectLabel: a.SubjectLabel, Hash: a.Hash}
	}
	return List(c, out, page, p.Total)
}

func csvCell(s string) string {
	if s != "" && strings.ContainsRune("=+-@\t\r", rune(s[0])) {
		return "'" + s
	}
	return s
}

func (h Admin) AuditCSV(c fiber.Ctx) error {
	f, err := auditFilter(c)
	if err != nil {
		return err
	}
	var buf bytes.Buffer
	w := csv.NewWriter(&buf)
	if err := w.Write([]string{"id", "time", "actor", "action", "subject_type", "subject_id", "record", "hash"}); err != nil {
		return err
	}
	err = h.Service.EachAudit(c.Context(), f, func(a domain.AuditRecord) error {
		return w.Write([]string{
			strconv.FormatInt(a.ID, 10), a.At.UTC().Format(time.RFC3339), csvCell(a.ActorLabel), a.Action,
			a.SubjectType, csvCell(a.SubjectID), csvCell(a.SubjectLabel), a.Hash,
		})
	})
	if err != nil {
		return err
	}
	w.Flush()
	if err := w.Error(); err != nil {
		return err
	}
	name := "paperhouse-audit-" + clock.Day(h.Clock.Now()).Format(domain.DateLayout) + ".csv"
	c.Set(fiber.HeaderContentType, "text/csv; charset=utf-8")
	c.Set(fiber.HeaderContentDisposition, `attachment; filename="`+name+`"`)
	c.Set(fiber.HeaderCacheControl, "no-store")
	return c.Send(buf.Bytes())
}
