package handler

import (
	"fmt"
	"strconv"
	"time"

	"github.com/gofiber/fiber/v3"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/files"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/projects"
)

type Projects struct {
	Service *projects.Service
	Files   *files.Service
}

type personDTO struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Initials string `json:"initials"`
	Title    string `json:"title,omitempty"`
	Program  string `json:"program,omitempty"`
	Semester int    `json:"semester,omitempty"`
}

func toPerson(p domain.Person) personDTO {
	return personDTO{ID: p.ID, Name: p.Name, Initials: p.Initials(), Title: p.Title, Program: p.Program, Semester: p.Semester}
}

type recognitionDTO struct {
	Acknowledgement   bool   `json:"acknowledgement"`
	CoauthorCondition string `json:"coauthorCondition,omitempty"`
	Certificate       bool   `json:"certificate"`
	Text              string `json:"text,omitempty"`
}

type needInputDTO struct {
	Type              string          `json:"type"`
	Title             string          `json:"title"`
	Description       string          `json:"description"`
	Source            string          `json:"source"`
	CreditRoles       []string        `json:"creditRoles"`
	Skills            []string        `json:"skills"`
	HoursPerWeek      int             `json:"hoursPerWeek"`
	DurationWeeks     int             `json:"durationWeeks"`
	Slots             int             `json:"slots"`
	WorkMode          string          `json:"workMode"`
	ApplyBy           *string         `json:"applyBy"`
	Recognition       *recognitionDTO `json:"recognition"`
	InformantTarget   int             `json:"informantTarget"`
	SessionMinutes    int             `json:"sessionMinutes"`
	InformantMode     string          `json:"informantMode"`
	FundsTarget       int64           `json:"fundsTarget"`
	ResourceItem      string          `json:"resourceItem"`
	ResourceQtyNeeded int             `json:"resourceQtyNeeded"`
}

func (in needInputDTO) toDomain() (domain.Need, error) {
	fields := map[string]string{}
	n := domain.Need{
		Type: in.Type, Title: in.Title, Description: in.Description, Source: in.Source,
		CreditRoles: in.CreditRoles, Skills: in.Skills,
		HoursPerWeek: in.HoursPerWeek, DurationWeeks: in.DurationWeeks, Slots: in.Slots, WorkMode: in.WorkMode,
		ApplyBy:         parseDate(in.ApplyBy, "applyBy", fields),
		InformantTarget: in.InformantTarget, SessionMinutes: in.SessionMinutes, InformantMode: in.InformantMode,
		FundsTarget: in.FundsTarget, ResourceItem: in.ResourceItem, ResourceQtyNeeded: in.ResourceQtyNeeded,
	}
	if in.Recognition != nil {
		n.Recognition = domain.Recognition{
			Acknowledgement: in.Recognition.Acknowledgement, CoauthorCondition: in.Recognition.CoauthorCondition,
			Certificate: in.Recognition.Certificate,
		}
	}
	if len(fields) > 0 {
		return n, domain.Validation(fields)
	}
	return n, nil
}

type needDTO struct {
	ID                 string          `json:"id"`
	ProjectID          string          `json:"projectId"`
	Type               string          `json:"type"`
	Status             string          `json:"status"`
	Source             string          `json:"source"`
	Title              string          `json:"title"`
	Description        string          `json:"description,omitempty"`
	CreditRoles        []string        `json:"creditRoles,omitempty"`
	Skills             []string        `json:"skills,omitempty"`
	HoursPerWeek       int             `json:"hoursPerWeek,omitempty"`
	DurationWeeks      int             `json:"durationWeeks,omitempty"`
	Slots              int             `json:"slots,omitempty"`
	WorkMode           string          `json:"workMode,omitempty"`
	ApplyBy            string          `json:"applyBy,omitempty"`
	Recognition        *recognitionDTO `json:"recognition,omitempty"`
	InformantTarget    int             `json:"informantTarget,omitempty"`
	SessionMinutes     int             `json:"sessionMinutes,omitempty"`
	InformantMode      string          `json:"informantMode,omitempty"`
	FundsTarget        int64           `json:"fundsTarget,omitempty"`
	ResourceItem       string          `json:"resourceItem,omitempty"`
	ResourceQtyNeeded  int             `json:"resourceQtyNeeded,omitempty"`
	ResourceQtyOffered *int            `json:"resourceQtyOffered,omitempty"`
	FilledSlots        int             `json:"filledSlots"`
	FundingGoalID      string          `json:"fundingGoalId,omitempty"`
	FundsPledged       *int64          `json:"fundsPledged,omitempty"`
	ConsentSessionSlug string          `json:"consentSessionSlug,omitempty"`
	InformantConsented *int            `json:"informantConsented,omitempty"`
	CreatedAt          time.Time       `json:"createdAt"`
}

func toNeed(n domain.Need) needDTO {
	out := needDTO{
		ID: n.ID, ProjectID: n.ProjectID, Type: n.Type, Status: n.Status, Source: n.Source,
		Title: n.Title, Description: n.Description, CreditRoles: n.CreditRoles, Skills: n.Skills,
		HoursPerWeek: n.HoursPerWeek, DurationWeeks: n.DurationWeeks, Slots: n.Slots, WorkMode: n.WorkMode,
		ApplyBy:         formatDate(n.ApplyBy),
		InformantTarget: n.InformantTarget, SessionMinutes: n.SessionMinutes, InformantMode: n.InformantMode,
		FundsTarget: n.FundsTarget, ResourceItem: n.ResourceItem, ResourceQtyNeeded: n.ResourceQtyNeeded,
		FilledSlots: n.FilledSlots, CreatedAt: n.CreatedAt.UTC(),
	}
	switch n.Type {
	case domain.NeedAssistant:
		out.Recognition = &recognitionDTO{
			Acknowledgement: n.Recognition.Acknowledgement, CoauthorCondition: n.Recognition.CoauthorCondition,
			Certificate: n.Recognition.Certificate, Text: n.Recognition.Text(),
		}
	case domain.NeedResources:
		offered := n.ResourceQtyOffered
		out.ResourceQtyOffered = &offered
	case domain.NeedFunds:
		pledged := n.FundsPledged
		out.FundingGoalID, out.FundsPledged = n.FundingGoalID, &pledged
	case domain.NeedInformant:
		consented := n.InformantConsented
		out.ConsentSessionSlug, out.InformantConsented = n.ConsentSessionSlug, &consented
	}
	return out
}

func toNeeds(list []domain.Need) []needDTO {
	out := make([]needDTO, len(list))
	for i, n := range list {
		out[i] = toNeed(n)
	}
	return out
}

type projectInputDTO struct {
	Title     string  `json:"title"`
	Abstract  string  `json:"abstract"`
	Faculty   string  `json:"faculty"`
	Program   string  `json:"program"`
	StartDate *string `json:"startDate"`
	EndDate   *string `json:"endDate"`
}

func (in projectInputDTO) toDomain() (domain.Project, error) {
	fields := map[string]string{}
	p := domain.Project{
		Title: in.Title, Abstract: in.Abstract, Faculty: in.Faculty, Program: in.Program,
		StartDate: parseDate(in.StartDate, "startDate", fields),
		EndDate:   parseDate(in.EndDate, "endDate", fields),
	}
	if len(fields) > 0 {
		return p, domain.Validation(fields)
	}
	return p, nil
}

type projectSummaryDTO struct {
	ID             string    `json:"id"`
	Slug           string    `json:"slug"`
	Title          string    `json:"title"`
	Status         string    `json:"status"`
	StartDate      string    `json:"startDate,omitempty"`
	EndDate        string    `json:"endDate,omitempty"`
	NeedCount      int       `json:"needCount"`
	ApplicantCount int       `json:"applicantCount"`
	UpdatedAt      time.Time `json:"updatedAt"`
	CoverURL       string    `json:"coverUrl,omitempty"`
}

func toSummary(p domain.Project) projectSummaryDTO {
	return projectSummaryDTO{
		ID: p.ID, Slug: p.Slug, Title: p.Title, Status: p.Status,
		StartDate: formatDate(p.StartDate), EndDate: formatDate(p.EndDate),
		NeedCount: p.NeedCount, ApplicantCount: p.ApplicantCount, UpdatedAt: p.UpdatedAt.UTC(),
		CoverURL: coverURL(p),
	}
}

type projectDTO struct {
	projectSummaryDTO
	Abstract    string     `json:"abstract"`
	Faculty     string     `json:"faculty,omitempty"`
	Program     string     `json:"program,omitempty"`
	Owner       personDTO  `json:"owner"`
	Needs       []needDTO  `json:"needs"`
	PublishedAt *time.Time `json:"publishedAt"`
}

func toProject(p domain.Project) projectDTO {
	p.NeedCount = len(p.Needs)
	return projectDTO{
		projectSummaryDTO: toSummary(p),
		Abstract:          p.Abstract, Faculty: p.Faculty, Program: p.Program,
		Owner: toPerson(p.Owner), Needs: toNeeds(p.Needs), PublishedAt: p.PublishedAt,
	}
}

func (h Projects) List(c fiber.Ctx) error {
	page := pageParams(c)
	list, total, err := h.Service.List(c.Context(), ActorOf(c), c.Query("status"), page)
	if err != nil {
		return err
	}
	out := make([]projectSummaryDTO, len(list))
	for i, p := range list {
		out[i] = toSummary(p)
	}
	return List(c, out, page, total)
}

func (h Projects) Create(c fiber.Ctx) error {
	var in projectInputDTO
	if err := bind(c, &in); err != nil {
		return err
	}
	p, err := in.toDomain()
	if err != nil {
		return err
	}
	created, err := h.Service.Create(c.Context(), ActorOf(c), p)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusCreated, toProject(created))
}

func (h Projects) Get(c fiber.Ctx) error {
	id, err := idParam(c, "projectId")
	if err != nil {
		return err
	}
	p, err := h.Service.Get(c.Context(), ActorOf(c), id)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, toProject(p))
}

func (h Projects) Update(c fiber.Ctx) error {
	id, err := idParam(c, "projectId")
	if err != nil {
		return err
	}
	var in projectInputDTO
	if err := bind(c, &in); err != nil {
		return err
	}
	p, err := in.toDomain()
	if err != nil {
		return err
	}
	updated, err := h.Service.Update(c.Context(), ActorOf(c), id, p)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, toProject(updated))
}

func (h Projects) Delete(c fiber.Ctx) error {
	id, err := idParam(c, "projectId")
	if err != nil {
		return err
	}
	if err := h.Service.Delete(c.Context(), ActorOf(c), id); err != nil {
		return err
	}
	return c.SendStatus(fiber.StatusNoContent)
}

func (h Projects) Publish(c fiber.Ctx) error {
	id, err := idParam(c, "projectId")
	if err != nil {
		return err
	}
	p, err := h.Service.Publish(c.Context(), ActorOf(c), id)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, toProject(p))
}

func (h Projects) Status(c fiber.Ctx) error {
	id, err := idParam(c, "projectId")
	if err != nil {
		return err
	}
	var in struct {
		Status string `json:"status"`
	}
	if err := bind(c, &in); err != nil {
		return err
	}
	p, err := h.Service.ChangeStatus(c.Context(), ActorOf(c), id, in.Status)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, toProject(p))
}

func (h Projects) AddNeed(c fiber.Ctx) error {
	id, err := idParam(c, "projectId")
	if err != nil {
		return err
	}
	var in needInputDTO
	if err := bind(c, &in); err != nil {
		return err
	}
	n, err := in.toDomain()
	if err != nil {
		return err
	}
	created, err := h.Service.AddNeed(c.Context(), ActorOf(c), id, n)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusCreated, toNeed(created))
}

func (h Projects) UpdateNeed(c fiber.Ctx) error {
	id, err := idParam(c, "needId")
	if err != nil {
		return err
	}
	var in needInputDTO
	if err := bind(c, &in); err != nil {
		return err
	}
	n, err := in.toDomain()
	if err != nil {
		return err
	}
	updated, err := h.Service.UpdateNeed(c.Context(), ActorOf(c), id, n)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, toNeed(updated))
}

func (h Projects) DeleteNeed(c fiber.Ctx) error {
	id, err := idParam(c, "needId")
	if err != nil {
		return err
	}
	if err := h.Service.DeleteNeed(c.Context(), ActorOf(c), id); err != nil {
		return err
	}
	return c.SendStatus(fiber.StatusNoContent)
}

type publicSummaryDTO struct {
	AssistantSlots   int `json:"assistantSlots"`
	InformantsOpen   int `json:"informantsOpen"`
	InformantsTarget int `json:"informantsTarget"`
	ResourcesOffered int `json:"resourcesOffered"`
	ResourcesNeeded  int `json:"resourcesNeeded"`
}

type publicProjectDTO struct {
	ID        string           `json:"id"`
	Slug      string           `json:"slug"`
	Title     string           `json:"title"`
	Abstract  string           `json:"abstract"`
	Status    string           `json:"status"`
	Faculty   string           `json:"faculty,omitempty"`
	Campus    string           `json:"campus,omitempty"`
	Program   string           `json:"program,omitempty"`
	StartDate string           `json:"startDate,omitempty"`
	EndDate   string           `json:"endDate,omitempty"`
	Owner     personDTO        `json:"owner"`
	Needs     []needDTO        `json:"needs"`
	Summary   publicSummaryDTO `json:"summary"`
	CoverURL  string           `json:"coverUrl,omitempty"`
}

func toPublicProject(p domain.Project) publicProjectDTO {
	var sum publicSummaryDTO
	for _, n := range p.Needs {
		switch n.Type {
		case domain.NeedAssistant:
			if n.Status == domain.NeedOpen {
				sum.AssistantSlots += max(n.Slots-n.FilledSlots, 0)
			}
		case domain.NeedInformant:
			sum.InformantsTarget += n.InformantTarget
			if n.Status == domain.NeedOpen {
				sum.InformantsOpen += n.InformantTarget
			}
		case domain.NeedResources:
			sum.ResourcesNeeded += n.ResourceQtyNeeded
			sum.ResourcesOffered += n.ResourceQtyOffered
		}
	}
	return publicProjectDTO{
		ID: p.ID, Slug: p.Slug, Title: p.Title, Abstract: p.Abstract, Status: p.Status,
		Faculty: p.Faculty, Campus: p.Owner.Campus, Program: p.Program,
		StartDate: formatDate(p.StartDate), EndDate: formatDate(p.EndDate),
		Owner: toPerson(p.Owner), Needs: toNeeds(p.Needs), Summary: sum, CoverURL: coverURL(p),
	}
}

func (h Projects) Public(c fiber.Ctx) error {
	slug, err := slugParam(c)
	if err != nil {
		return err
	}
	p, err := h.Service.Public(c.Context(), slug)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, toPublicProject(p))
}

type todoDTO struct {
	Kind   string `json:"kind"`
	Title  string `json:"title"`
	Detail string `json:"detail,omitempty"`
	Link   string `json:"link"`
}

func plural(n int, one, many string) string {
	if n == 1 {
		return fmt.Sprintf("%d %s", n, one)
	}
	return fmt.Sprintf("%d %s", n, many)
}

func (h Projects) Dashboard(c fiber.Ctx) error {
	d, err := h.Service.Dashboard(c.Context(), ActorOf(c))
	if err != nil {
		return err
	}
	k := d.Counters
	todo := []todoDTO{}
	if k.LogsToVerify > 0 {
		todo = append(todo, todoDTO{Kind: "verify_logs", Title: "Verify " + plural(k.LogsToVerify, "log entry", "log entries"), Link: "/owner/verify"})
	}
	if k.Applicants > 0 {
		todo = append(todo, todoDTO{Kind: "review_applicants", Title: "Review " + plural(k.Applicants, "new applicant", "new applicants"), Link: "/owner/applicants"})
	}
	if k.AgreementsAwaiting > 0 {
		todo = append(todo, todoDTO{Kind: "agreement", Title: plural(k.AgreementsAwaiting, "agreement", "agreements") + " waiting for the student", Link: "/owner/agreements"})
	}
	if k.DraftProjects > 0 {
		todo = append(todo, todoDTO{Kind: "continue_draft", Title: "Continue posting " + plural(k.DraftProjects, "draft project", "draft projects"), Link: "/owner/projects?status=draft"})
	}
	summaries := make([]projectSummaryDTO, len(d.Projects))
	for i, p := range d.Projects {
		summaries[i] = toSummary(p)
	}
	counters := fiber.Map{
		"openNeeds": k.OpenNeeds, "openNeedsProjects": k.OpenNeedsProjects,
		"applicants": k.Applicants, "applicantsAssistant": k.ApplicantsAssistant, "applicantsInformant": 0,
		"logsToVerify": k.LogsToVerify, "agreementsAwaiting": k.AgreementsAwaiting,
	}
	if k.OldestWaiting != nil {
		counters["oldestWaitingDays"] = d.OldestDays
	}
	return Data(c, fiber.StatusOK, fiber.Map{
		"greetingName": d.GreetingName, "today": d.Today.Format(domain.DateLayout),
		"counters": counters, "todo": todo, "projects": summaries,
	})
}

func coverURL(p domain.Project) string {
	switch {
	case p.CoverFileID == "":
		return ""
	case p.Status == domain.ProjectDraft:
		return "/api/v1/files/" + p.CoverFileID
	}
	return "/api/v1/public/projects/" + p.Slug + "/cover?v=" + p.CoverFileID[:8]
}

func (h Projects) SetCover(c fiber.Ctx) error {
	id, err := idParam(c, "projectId")
	if err != nil {
		return err
	}
	var in struct {
		FileID string `json:"fileId"`
	}
	if err := bind(c, &in); err != nil {
		return err
	}
	fileID, err := parseUUID(in.FileID)
	if err != nil {
		return domain.Validation(map[string]string{"fileId": "Upload a PNG, JPG or WebP image first."})
	}
	p, err := h.Service.SetCover(c.Context(), ActorOf(c), id, fileID)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, toProject(p))
}

func (h Projects) RemoveCover(c fiber.Ctx) error {
	id, err := idParam(c, "projectId")
	if err != nil {
		return err
	}
	p, err := h.Service.SetCover(c.Context(), ActorOf(c), id, "")
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, toProject(p))
}

func (h Projects) PublicCover(c fiber.Ctx) error {
	slug, err := slugParam(c)
	if err != nil {
		return err
	}
	fileID, err := h.Service.PublicCover(c.Context(), slug)
	if err != nil {
		return err
	}
	f, body, err := h.Files.OpenPublic(c.Context(), fileID, "cover")
	if err != nil {
		return err
	}
	c.Set(fiber.HeaderContentType, f.Mime)
	c.Set(fiber.HeaderXContentTypeOptions, "nosniff")
	c.Set(fiber.HeaderContentSecurityPolicy, "sandbox")
	c.Set(fiber.HeaderCacheControl, "public, max-age=86400")
	c.Set(fiber.HeaderContentLength, strconv.FormatInt(f.SizeBytes, 10))
	return c.SendStream(body)
}
