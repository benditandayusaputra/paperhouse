package handler

import (
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v3"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/qr"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/portfolio"
)

type Portfolio struct {
	Service *portfolio.Service
}

type signatureDTO struct {
	ContentHash  string    `json:"contentHash"`
	SignedAt     time.Time `json:"signedAt"`
	KeyIDEd25519 string    `json:"keyIdEd25519"`
	KeyIDMldsa   string    `json:"keyIdMldsa"`
}

func toSignature(s *domain.Snapshot) *signatureDTO {
	if s == nil {
		return nil
	}
	return &signatureDTO{ContentHash: s.ContentHash, SignedAt: s.SignedAt.UTC(), KeyIDEd25519: s.KeyIDEd25519, KeyIDMldsa: s.KeyIDMLDSA}
}

func (h Portfolio) publicPortfolio(p domain.PortfolioPayload, status string, snap *domain.Snapshot) fiber.Map {
	projects := make([]fiber.Map, len(p.Projects))
	for i, project := range p.Projects {
		entries := make([]fiber.Map, len(project.Entries))
		for j, e := range project.Entries {
			entries[j] = fiber.Map{
				"code": e.Code, "weekNo": e.WeekNo, "weekStart": e.WeekStart, "weekEnd": e.WeekEnd,
				"minutes": e.Minutes, "role": e.Role, "description": e.Description,
			}
		}
		roles := make([]roleDegreeDTO, len(project.Agreement.Roles))
		for j, r := range project.Agreement.Roles {
			roles[j] = roleDegreeDTO{Role: r.Role, Degree: r.Degree}
		}
		agreement := fiber.Map{"code": project.Agreement.Code, "version": project.Agreement.Version,
			"hoursPerWeek": project.Agreement.HoursPerWeek, "roles": roles}
		if project.Agreement.Recognition != "" {
			agreement["recognition"] = project.Agreement.Recognition
		}
		owner := fiber.Map{"name": project.Owner.Name}
		if project.Owner.Title != "" {
			owner["title"] = project.Owner.Title
		}
		projects[i] = fiber.Map{"title": project.Title, "startDate": project.StartDate, "endDate": project.EndDate,
			"owner": owner, "agreement": agreement, "entries": entries}
	}
	student := fiber.Map{"name": p.Student.Name, "initials": domain.User{Name: p.Student.Name}.Initials()}
	for key, value := range map[string]string{"program": p.Student.Program, "faculty": p.Student.Faculty, "campus": p.Student.Campus} {
		if value != "" {
			student[key] = value
		}
	}
	if p.Student.Semester > 0 {
		student["semester"] = p.Student.Semester
	}
	out := fiber.Map{
		"slug": p.Slug, "status": status, "student": student, "projects": projects,
		"totals": fiber.Map{"projects": p.Totals.Projects, "minutes": p.Totals.Minutes, "roles": p.Totals.Roles, "entries": p.Totals.Entries},
	}
	if p.Slug != "" {
		out["verifyUrl"] = h.Service.VerifyURL(p.Slug)
	}
	if sig := toSignature(snap); sig != nil {
		out["signature"] = sig
	}
	return out
}

func firstLine(s string) string {
	line, _, _ := strings.Cut(s, "\n")
	return excerpt(line, 120)
}

func (h Portfolio) manager(c fiber.Ctx, m portfolio.Manager) error {
	var link any
	if m.Link != nil {
		link = fiber.Map{
			"slug": m.Link.Slug, "url": h.Service.PublicURL(m.Link.Slug), "verifyUrl": h.Service.VerifyURL(m.Link.Slug),
			"status": m.Link.Status, "createdAt": m.Link.CreatedAt.UTC(),
		}
	}
	entries := make([]fiber.Map, len(m.Entries))
	for i, e := range m.Entries {
		current := e.Entry.Current()
		entries[i] = fiber.Map{
			"entryId": e.Entry.ID, "code": e.Entry.Code, "projectTitle": e.ProjectTitle, "weekNo": e.Entry.WeekNo,
			"title": firstLine(current.Description), "minutes": current.Minutes, "status": e.Entry.Status,
			"isPublic": e.Entry.IsPublic, "selectable": e.Entry.Status == domain.EntryVerified,
		}
	}
	previewStatus := map[string]string{"needs_resign": domain.VerifyChanged, "revoked": domain.VerifyRevoked}[m.Status]
	if previewStatus == "" {
		previewStatus = domain.VerifyValid
	}
	out := fiber.Map{
		"mode": m.Student.Privacy.PortfolioMode, "link": link, "signatureStatus": m.Status, "entries": entries,
		"preview": h.publicPortfolio(m.Preview, previewStatus, m.Snapshot),
	}
	if m.Snapshot != nil {
		out["lastSignature"] = toSignature(m.Snapshot)
		out["coverage"] = fiber.Map{"entries": m.Snapshot.EntryCount, "minutes": m.Snapshot.TotalMinutes}
	}
	return Data(c, fiber.StatusOK, out)
}

func (h Portfolio) respond(c fiber.Ctx, m portfolio.Manager, err error) error {
	if err != nil {
		return err
	}
	return h.manager(c, m)
}

func (h Portfolio) Get(c fiber.Ctx) error {
	m, err := h.Service.Manager(c.Context(), ActorOf(c))
	return h.respond(c, m, err)
}

func (h Portfolio) SetPublicEntries(c fiber.Ctx) error {
	var in struct {
		EntryIDs []string `json:"entryIds"`
	}
	if err := bind(c, &in); err != nil {
		return err
	}
	for _, id := range in.EntryIDs {
		if _, err := parseUUID(id); err != nil {
			return domain.Validation(map[string]string{"entryIds": "Choose your own verified entries."})
		}
	}
	if in.EntryIDs == nil {
		in.EntryIDs = []string{}
	}
	m, err := h.Service.SetPublicEntries(c.Context(), ActorOf(c), in.EntryIDs)
	return h.respond(c, m, err)
}

func (h Portfolio) Sign(c fiber.Ctx) error {
	m, err := h.Service.Sign(c.Context(), ActorOf(c))
	return h.respond(c, m, err)
}

func (h Portfolio) Revoke(c fiber.Ctx) error {
	m, err := h.Service.Revoke(c.Context(), ActorOf(c))
	return h.respond(c, m, err)
}

func (h Portfolio) QRPNG(c fiber.Ctx) error {
	slug, err := h.Service.ActiveSlug(c.Context(), ActorOf(c))
	if err != nil {
		return err
	}
	size, _ := strconv.Atoi(c.Query("size", "512"))
	size = min(max(size, 128), 2048)
	png, err := qr.PNG(h.Service.VerifyURL(slug), size)
	if err != nil {
		return err
	}
	c.Set(fiber.HeaderContentType, "image/png")
	c.Set(fiber.HeaderContentDisposition, `attachment; filename="`+slug+`-qr.png"`)
	return c.Send(png)
}

func (h Portfolio) sendSVG(c fiber.Ctx, slug string) error {
	svg, err := qr.SVG(h.Service.VerifyURL(slug))
	if err != nil {
		return err
	}
	c.Set(fiber.HeaderContentType, "image/svg+xml")
	c.Set(fiber.HeaderXContentTypeOptions, "nosniff")
	return c.SendString(svg)
}

func (h Portfolio) QRSVG(c fiber.Ctx) error {
	slug, err := h.Service.ActiveSlug(c.Context(), ActorOf(c))
	if err != nil {
		return err
	}
	c.Set(fiber.HeaderContentDisposition, `attachment; filename="`+slug+`-qr.svg"`)
	return h.sendSVG(c, slug)
}

func (h Portfolio) PublicQRSVG(c fiber.Ctx) error {
	slug, err := slugParam(c)
	if err != nil {
		return err
	}
	if err := h.Service.PublicSlug(c.Context(), slug); err != nil {
		return err
	}
	return h.sendSVG(c, slug)
}

func (h Portfolio) Public(c fiber.Ctx) error {
	slug, err := slugParam(c)
	if err != nil {
		return err
	}
	v, err := h.Service.Verify(c.Context(), slug)
	if err != nil {
		return err
	}
	c.Set(fiber.HeaderCacheControl, "no-store")
	if v.Status == domain.VerifyRevoked {
		return Data(c, fiber.StatusOK, fiber.Map{
			"slug": slug, "status": v.Status, "projects": []any{},
			"student": fiber.Map{"name": "", "initials": ""},
			"totals":  fiber.Map{"projects": 0, "minutes": 0, "roles": 0, "entries": 0},
		})
	}
	return Data(c, fiber.StatusOK, h.publicPortfolio(v.Signed, v.Status, v.Snapshot))
}

func day(t time.Time) string { return domain.HumanDate(clock.Day(t)) }

func (h Portfolio) Verify(c fiber.Ctx) error {
	slug, err := slugParam(c)
	if err != nil {
		return err
	}
	v, err := h.Service.Verify(c.Context(), slug)
	if err != nil {
		return err
	}
	c.Set(fiber.HeaderCacheControl, "no-store")
	c.Set("X-Robots-Tag", "noindex")
	check := func(key, result, title, detail string) fiber.Map {
		return fiber.Map{"key": key, "result": result, "title": title, "detail": detail}
	}
	linkActive := check("linkActive", "pass", "Link active", "The student has not revoked this link.")
	technical := fiber.Map{"link": h.Service.PublicURL(slug), "currentHash": nil}
	out := fiber.Map{"status": v.Status, "checkedAt": v.CheckedAt.UTC(), "technical": technical}

	if v.Status == domain.VerifyRevoked {
		revokedAt := v.Link.RevokedAt
		out["headline"] = "This link was revoked by the student"
		out["subline"] = "The student turned off this public link. It does not say anything about the work itself."
		detail := "The record is no longer shown."
		if revokedAt != nil {
			detail = fmt.Sprintf("Revoked by the student on %s. The record is no longer shown.", day(*revokedAt))
			out["revokedAt"] = revokedAt.UTC()
		}
		out["checks"] = []fiber.Map{
			check("linkActive", "fail", "Link revoked", detail),
			check("signature", "skipped", "Signature not checked", "There is nothing public to check while the link is revoked."),
		}
		out["advice"] = "Ask the student for a current portfolio link. If they share a new one, it will carry a new signature and QR code."
		return Data(c, fiber.StatusOK, out)
	}

	signedOn := day(v.Snapshot.SignedAt)
	technical["recordHash"] = v.Snapshot.ContentHash
	technical["currentHash"] = v.CurrentHash
	technical["signedAt"] = v.Snapshot.SignedAt.UTC()
	keys := make([]fiber.Map, len(v.Keys))
	for i, k := range v.Keys {
		keys[i] = fiber.Map{"keyId": k.KeyID, "algorithm": k.Algorithm, "fingerprint": k.Fingerprint,
			"publicKey": k.PublicKey, "createdAt": k.CreatedAt.UTC(), "retiredAt": k.RetiredAt}
	}
	technical["keys"] = keys

	projects := make([]fiber.Map, len(v.Signed.Projects))
	for i, p := range v.Signed.Projects {
		roles := make([]string, len(p.Agreement.Roles))
		for j, r := range p.Agreement.Roles {
			roles[j] = r.Role
		}
		projects[i] = fiber.Map{"title": p.Title, "roles": roles, "verifiedBy": p.Owner.Name, "startDate": p.StartDate, "endDate": p.EndDate}
	}
	student := fiber.Map{"name": v.Signed.Student.Name, "initials": domain.User{Name: v.Signed.Student.Name}.Initials()}
	if v.Signed.Student.Program != "" {
		student["program"] = v.Signed.Student.Program
	}
	if v.Signed.Student.Campus != "" {
		student["campus"] = v.Signed.Student.Campus
	}
	out["summary"] = fiber.Map{
		"student":  student,
		"totals":   fiber.Map{"projects": v.Signed.Totals.Projects, "minutes": v.Signed.Totals.Minutes, "entries": v.Signed.Totals.Entries},
		"projects": projects,
	}

	switch v.Status {
	case domain.VerifyValid:
		out["headline"] = "This record is genuine"
		out["subline"] = fmt.Sprintf("Signed by PaperHouse on %s and unchanged since. Checked just now.", signedOn)
		out["checks"] = []fiber.Map{
			check("signature", "pass", "Signature matches", "Signed with both PaperHouse keys (Ed25519 and ML-DSA-65)."),
			check("unchanged", "pass", "Unchanged since "+signedOn, "Every entry matches the signed snapshot."),
			linkActive,
		}
	case domain.VerifyChanged:
		changed := "after " + signedOn
		if v.ChangedAt != nil {
			changed = "on " + day(*v.ChangedAt)
		}
		fields := len(v.Diff)
		noun := "fields"
		if fields == 1 {
			noun = "field"
		}
		out["headline"] = "This record changed after it was signed"
		out["subline"] = fmt.Sprintf("Something was edited after %s, so the signature no longer matches. The highlighted fields show what changed.", signedOn)
		out["checks"] = []fiber.Map{
			check("signature", "fail", "Signature does not match", fmt.Sprintf("The current record differs from the snapshot signed on %s.", signedOn)),
			check("unchanged", "fail", "Changed after signing", fmt.Sprintf("%d %s changed %s.", fields, noun, changed)),
			linkActive,
		}
		diff := make([]fiber.Map, len(v.Diff))
		for i, d := range v.Diff {
			item := fiber.Map{"path": d.Path, "label": d.Label, "before": d.Before, "after": d.After}
			if d.Context != "" {
				item["context"] = d.Context
			}
			if v.ChangedAt != nil {
				item["changedAt"] = v.ChangedAt.UTC()
			}
			diff[i] = item
		}
		out["diff"] = diff
		out["advice"] = "Ask the student to re-sign their portfolio. The owner must verify the edited entry first, then the student re-signs. The link and QR code stay the same."
	default:
		out["headline"] = "This record's signature does not match"
		out["subline"] = "The stored record was altered after it was signed, so it cannot be trusted."
		out["checks"] = []fiber.Map{
			check("signature", "fail", "Signature does not match", "The stored snapshot does not match its signature."),
			check("unchanged", "skipped", "Changes not checked", "The signed snapshot cannot be trusted, so there is nothing to compare."),
			linkActive,
		}
		out["advice"] = "Ask the student for a new link, and report this record to the faculty PaperHouse admin."
	}
	return Data(c, fiber.StatusOK, out)
}
