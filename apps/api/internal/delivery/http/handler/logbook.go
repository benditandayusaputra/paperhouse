package handler

import (
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/logbook"
)

type Logbook struct {
	Service *logbook.Service
}

type entryVersionDTO struct {
	VersionNo   int          `json:"versionNo"`
	Status      string       `json:"status"`
	WorkDate    string       `json:"workDate"`
	Minutes     int          `json:"minutes"`
	Role        string       `json:"role"`
	Description string       `json:"description"`
	EvidenceURL string       `json:"evidenceUrl,omitempty"`
	File        *fileMetaDTO `json:"file,omitempty"`
	SubmittedAt *time.Time   `json:"submittedAt,omitempty"`
	VerifiedBy  *personDTO   `json:"verifiedBy,omitempty"`
	VerifiedAt  *time.Time   `json:"verifiedAt,omitempty"`
	ReturnedAt  *time.Time   `json:"returnedAt,omitempty"`
	ReturnNote  string       `json:"returnNote,omitempty"`
	ContentHash string       `json:"contentHash,omitempty"`
	CreatedAt   time.Time    `json:"createdAt"`
}

func toEntryVersion(v domain.EntryVersion) entryVersionDTO {
	out := entryVersionDTO{
		VersionNo: v.No, Status: v.Status, WorkDate: v.WorkDate.Format(domain.DateLayout), Minutes: v.Minutes,
		Role: v.Role, Description: v.Description, EvidenceURL: v.EvidenceURL, SubmittedAt: utc(v.SubmittedAt),
		VerifiedAt: utc(v.VerifiedAt), ReturnedAt: utc(v.ReturnedAt), ReturnNote: v.ReturnNote,
		ContentHash: v.ContentHash, CreatedAt: v.CreatedAt.UTC(),
	}
	if v.File != nil {
		meta := toFileMeta(*v.File)
		out.File = &meta
	}
	if v.VerifiedBy != "" {
		p := toPerson(domain.Person{ID: v.VerifiedBy, Name: v.VerifierName})
		out.VerifiedBy = &p
	}
	return out
}

type entryDTO struct {
	ID          string            `json:"id"`
	Code        string            `json:"code"`
	AgreementID string            `json:"agreementId"`
	WeekNo      int               `json:"weekNo"`
	WeekStart   string            `json:"weekStart"`
	WeekEnd     string            `json:"weekEnd"`
	DueDate     string            `json:"dueDate"`
	Status      string            `json:"status"`
	Current     entryVersionDTO   `json:"current"`
	Versions    []entryVersionDTO `json:"versions,omitempty"`
	IsPublic    bool              `json:"isPublic"`
}

func toEntry(e domain.Entry, withVersions bool) entryDTO {
	out := entryDTO{
		ID: e.ID, Code: e.Code, AgreementID: e.AgreementID, WeekNo: e.WeekNo,
		WeekStart: e.Week.Start.Format(domain.DateLayout), WeekEnd: e.Week.End.Format(domain.DateLayout),
		DueDate: e.Week.Due.Format(domain.DateLayout), Status: e.Status, Current: toEntryVersion(e.Current()), IsPublic: e.IsPublic,
	}
	if withVersions {
		for _, v := range e.Versions {
			out.Versions = append(out.Versions, toEntryVersion(v))
		}
	}
	return out
}

type entryInputDTO struct {
	WorkDate    *string `json:"workDate"`
	Minutes     int     `json:"minutes"`
	Role        string  `json:"role"`
	Description string  `json:"description"`
	EvidenceURL string  `json:"evidenceUrl"`
	FileID      string  `json:"fileId"`
	Submit      bool    `json:"submit"`
}

func (in entryInputDTO) toDomain() (domain.EntryVersion, error) {
	fields := map[string]string{}
	v := domain.EntryVersion{Minutes: in.Minutes, Role: in.Role, Description: in.Description, EvidenceURL: in.EvidenceURL, FileID: in.FileID}
	if d := parseDate(in.WorkDate, "workDate", fields); d != nil {
		v.WorkDate = *d
	}
	if in.FileID != "" {
		if _, err := uuid.Parse(in.FileID); err != nil {
			fields["fileId"] = "Upload the attachment again."
		}
	}
	if len(fields) > 0 {
		return v, domain.Validation(fields)
	}
	return v, nil
}

func (h Logbook) List(c fiber.Ctx) error {
	id, err := idParam(c, "agreementId")
	if err != nil {
		return err
	}
	book, err := h.Service.List(c.Context(), ActorOf(c), id)
	if err != nil {
		return err
	}
	totals := fiber.Map{"verifiedMinutes": 0, "verified": 0, "pending": 0, "returned": 0, "draft": 0}
	out := make([]entryDTO, len(book.Entries))
	for i, e := range book.Entries {
		out[i] = toEntry(e, false)
		totals[e.Status] = totals[e.Status].(int) + 1
		if e.Status == domain.EntryVerified {
			totals["verifiedMinutes"] = totals["verifiedMinutes"].(int) + e.Current().Minutes
		}
	}
	roles := make([]roleDegreeDTO, len(book.Active.Roles))
	for i, r := range book.Active.Roles {
		roles[i] = roleDegreeDTO{Role: r.Role, Degree: r.Degree}
	}
	totals["agreedMinutesPerWeek"] = book.Active.HoursPerWeek * 60
	totals["roles"] = roles
	totals["startDate"] = book.Active.StartDate.Format(domain.DateLayout)
	totals["weekCount"] = book.Active.WeekCount()
	return c.JSON(fiber.Map{"data": out, "meta": totals})
}

func (h Logbook) Create(c fiber.Ctx) error {
	id, err := idParam(c, "agreementId")
	if err != nil {
		return err
	}
	var in entryInputDTO
	if err := bind(c, &in); err != nil {
		return err
	}
	v, err := in.toDomain()
	if err != nil {
		return err
	}
	e, err := h.Service.Create(c.Context(), ActorOf(c), id, v, in.Submit)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusCreated, toEntry(e, true))
}

func (h Logbook) Update(c fiber.Ctx) error {
	id, err := idParam(c, "entryId")
	if err != nil {
		return err
	}
	var in entryInputDTO
	if err := bind(c, &in); err != nil {
		return err
	}
	v, err := in.toDomain()
	if err != nil {
		return err
	}
	e, err := h.Service.Update(c.Context(), ActorOf(c), id, v, in.Submit)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, toEntry(e, true))
}

func (h Logbook) entryAction(c fiber.Ctx, run func(id string) (domain.Entry, error)) error {
	id, err := idParam(c, "entryId")
	if err != nil {
		return err
	}
	e, err := run(id)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, toEntry(e, true))
}

func (h Logbook) Submit(c fiber.Ctx) error {
	return h.entryAction(c, func(id string) (domain.Entry, error) { return h.Service.Submit(c.Context(), ActorOf(c), id) })
}

func (h Logbook) Get(c fiber.Ctx) error {
	return h.entryAction(c, func(id string) (domain.Entry, error) { return h.Service.Get(c.Context(), ActorOf(c), id) })
}

func (h Logbook) Verify(c fiber.Ctx) error {
	return h.entryAction(c, func(id string) (domain.Entry, error) { return h.Service.Verify(c.Context(), ActorOf(c), id) })
}

func (h Logbook) Return(c fiber.Ctx) error {
	var in struct {
		Note string `json:"note"`
	}
	if err := bind(c, &in); err != nil {
		return err
	}
	return h.entryAction(c, func(id string) (domain.Entry, error) { return h.Service.Return(c.Context(), ActorOf(c), id, in.Note) })
}

func (h Logbook) Delete(c fiber.Ctx) error {
	id, err := idParam(c, "entryId")
	if err != nil {
		return err
	}
	if err := h.Service.Delete(c.Context(), ActorOf(c), id); err != nil {
		return err
	}
	return c.SendStatus(fiber.StatusNoContent)
}

func (h Logbook) Queue(c fiber.Ctx) error {
	projectID := c.Query("projectId")
	if projectID != "" {
		if _, err := uuid.Parse(projectID); err != nil {
			return domain.Validation(map[string]string{"projectId": "Unknown project."})
		}
	}
	q, err := h.Service.Queue(c.Context(), ActorOf(c), projectID, c.Query("status"))
	if err != nil {
		return err
	}
	items := make([]fiber.Map, len(q.Items))
	for i, item := range q.Items {
		items[i] = fiber.Map{
			"entry":              toEntry(item.Entry, true),
			"student":            toPerson(item.Agreement.Student),
			"project":            fiber.Map{"id": item.Agreement.ProjectID, "title": item.Agreement.Project.Title},
			"agreementRole":      roleDegreeDTO{Role: item.Role.Role, Degree: item.Role.Degree},
			"agreedHoursPerWeek": item.HoursPerWk,
			"waitingDays":        item.WaitingDays,
		}
	}
	return c.JSON(fiber.Map{"data": items, "meta": fiber.Map{
		"pending": q.Counts[domain.EntryPending], "verified": q.Counts[domain.EntryVerified], "returned": q.Counts[domain.EntryReturned],
	}})
}

func (h Logbook) BulkVerify(c fiber.Ctx) error {
	var in struct {
		IDs []string `json:"ids"`
	}
	if err := bind(c, &in); err != nil {
		return err
	}
	valid := []string{}
	invalid := map[string]bool{}
	for _, id := range in.IDs {
		if _, err := uuid.Parse(id); err != nil {
			invalid[id] = true
		} else {
			valid = append(valid, id)
		}
	}
	results := map[string]logbook.BulkResult{}
	if len(valid) > 0 {
		list, err := h.Service.BulkVerify(c.Context(), ActorOf(c), valid)
		if err != nil {
			return err
		}
		for _, r := range list {
			results[r.ID] = r
		}
	} else if len(in.IDs) == 0 || len(in.IDs) > 50 {
		return domain.Validation(map[string]string{"ids": "Choose 1 to 50 entries."})
	}
	out := make([]fiber.Map, len(in.IDs))
	for i, id := range in.IDs {
		r := results[id]
		item := fiber.Map{"id": id, "ok": r.OK}
		if invalid[id] {
			item["errorCode"] = "not_found"
		} else if r.ErrorCode != "" {
			item["errorCode"] = r.ErrorCode
		}
		out[i] = item
	}
	return Data(c, fiber.StatusOK, out)
}
