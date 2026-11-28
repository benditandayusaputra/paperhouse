package handler

import (
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gofiber/fiber/v3"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/applications"
)

type Applications struct {
	Service *applications.Service
}

type myApplicationDTO struct {
	ID          string    `json:"id"`
	Status      string    `json:"status"`
	SubmittedAt time.Time `json:"submittedAt"`
}

type projectRefDTO struct {
	ID       string `json:"id"`
	Slug     string `json:"slug"`
	Title    string `json:"title"`
	CoverURL string `json:"coverUrl,omitempty"`
}

type needCardDTO struct {
	Need          needDTO           `json:"need"`
	Project       projectRefDTO     `json:"project"`
	Owner         personDTO         `json:"owner"`
	MatchPercent  *int              `json:"matchPercent,omitempty"`
	MyApplication *myApplicationDTO `json:"myApplication,omitempty"`
}

func toMyApplication(a *domain.Application) *myApplicationDTO {
	if a == nil {
		return nil
	}
	return &myApplicationDTO{ID: a.ID, Status: a.Status, SubmittedAt: a.SubmittedAt.UTC()}
}

func toNeedCard(c domain.NeedCard) needCardDTO {
	return needCardDTO{
		Need:          toNeed(c.Need),
		Project:       projectRefDTO{ID: c.Project.ID, Slug: c.Project.Slug, Title: c.Project.Title, CoverURL: coverURL(c.Project)},
		Owner:         toPerson(c.Project.Owner),
		MatchPercent:  c.MatchPercent,
		MyApplication: toMyApplication(c.MyApplication),
	}
}

func (h Applications) Explore(c fiber.Ctx) error {
	f := domain.ExploreFilter{
		Query: strings.TrimSpace(c.Query("q")), Skill: strings.TrimSpace(c.Query("skill")),
		Faculty: c.Query("faculty"), WorkMode: c.Query("workMode"), Sort: c.Query("sort"),
	}
	for _, t := range strings.Split(c.Query("type"), ",") {
		if t = strings.TrimSpace(t); t != "" {
			f.Types = append(f.Types, t)
		}
	}
	f.MaxHours, _ = strconv.Atoi(c.Query("maxHours"))
	f.MaxWeeks, _ = strconv.Atoi(c.Query("maxWeeks"))
	if utf8.RuneCountInString(f.Query) > 80 || utf8.RuneCountInString(f.Skill) > 40 {
		return domain.Validation(map[string]string{"q": "Use a shorter search."})
	}
	page := pageParams(c)
	cards, total, projectCount, err := h.Service.Explore(c.Context(), ActorOf(c), f, page)
	if err != nil {
		return err
	}
	out := make([]needCardDTO, len(cards))
	for i, card := range cards {
		out[i] = toNeedCard(card)
	}
	return c.JSON(fiber.Map{"data": out, "meta": fiber.Map{"page": page.Number, "pageSize": page.Size, "total": total, "projectCount": projectCount}})
}

type studentNeedDTO struct {
	needDTO
	MatchPercent  *int              `json:"matchPercent,omitempty"`
	MyApplication *myApplicationDTO `json:"myApplication,omitempty"`
}

func (h Applications) StudentProject(c fiber.Ctx) error {
	slug, err := slugParam(c)
	if err != nil {
		return err
	}
	p, cards, err := h.Service.StudentProject(c.Context(), ActorOf(c), slug)
	if err != nil {
		return err
	}
	p.Needs = p.Needs[:0]
	needs := make([]studentNeedDTO, len(cards))
	for i, card := range cards {
		p.Needs = append(p.Needs, card.Need)
		needs[i] = studentNeedDTO{needDTO: toNeed(card.Need), MatchPercent: card.MatchPercent, MyApplication: toMyApplication(card.MyApplication)}
	}
	return Data(c, fiber.StatusOK, studentProjectDTO{publicProjectDTO: toPublicProject(p), Needs: needs})
}

type studentProjectDTO struct {
	publicProjectDTO
	Needs []studentNeedDTO `json:"needs"`
}

type timelineStepDTO struct {
	Status string     `json:"status"`
	Label  string     `json:"label"`
	At     *time.Time `json:"at,omitempty"`
	Hint   string     `json:"hint,omitempty"`
}

type studentApplicationDTO struct {
	ID            string            `json:"id"`
	Status        string            `json:"status"`
	Need          fiber.Map         `json:"need"`
	Project       projectRefDTO     `json:"project"`
	Owner         personDTO         `json:"owner"`
	MatchPercent  int               `json:"matchPercent"`
	SubmittedAt   time.Time         `json:"submittedAt"`
	Timeline      []timelineStepDTO `json:"timeline"`
	CanWithdraw   bool              `json:"canWithdraw"`
	AgreementID   string            `json:"agreementId,omitempty"`
	DeclineReason string            `json:"declineReason,omitempty"`
}

func utc(t *time.Time) *time.Time {
	if t == nil {
		return nil
	}
	u := t.UTC()
	return &u
}

func timeline(a domain.Application) []timelineStepDTO {
	submitted := a.SubmittedAt.UTC()
	steps := []timelineStepDTO{{Status: domain.AppSubmitted, Label: "Submitted", At: &submitted}}
	if a.ShortlistedAt != nil {
		steps = append(steps, timelineStepDTO{Status: domain.AppShortlisted, Label: "Shortlisted", At: utc(a.ShortlistedAt)})
	}
	switch a.Status {
	case domain.AppAccepted:
		steps = append(steps, timelineStepDTO{Status: a.Status, Label: "Accepted", At: utc(a.DecidedAt), Hint: "Next: review the Research Agreement."})
	case domain.AppDeclined:
		steps = append(steps, timelineStepDTO{Status: a.Status, Label: "Declined", At: utc(a.DecidedAt)})
	case domain.AppWithdrawn:
		steps = append(steps, timelineStepDTO{Status: a.Status, Label: "Withdrawn", At: utc(a.WithdrawnAt)})
	}
	return steps
}

func toStudentApplication(a domain.Application) studentApplicationDTO {
	return studentApplicationDTO{
		ID: a.ID, Status: a.Status,
		Need:         fiber.Map{"id": a.Need.ID, "title": a.Need.Title, "type": a.Need.Type},
		Project:      projectRefDTO{ID: a.Project.ID, Slug: a.Project.Slug, Title: a.Project.Title},
		Owner:        toPerson(a.Project.Owner),
		MatchPercent: a.MatchPercent, SubmittedAt: a.SubmittedAt.UTC(), Timeline: timeline(a),
		CanWithdraw: a.Active(), AgreementID: a.AgreementID, DeclineReason: a.DeclineReason,
	}
}

type applicationInputDTO struct {
	Motivation    string   `json:"motivation"`
	HoursPerWeek  int      `json:"hoursPerWeek"`
	AvailableFrom *string  `json:"availableFrom"`
	PreferredDays []string `json:"preferredDays"`
	CVFileID      string   `json:"cvFileId"`
	ShareProfile  bool     `json:"shareProfile"`
}

func (h Applications) Apply(c fiber.Ctx) error {
	needID, err := idParam(c, "needId")
	if err != nil {
		return err
	}
	var in applicationInputDTO
	if err := bind(c, &in); err != nil {
		return err
	}
	fields := map[string]string{}
	from := parseDate(in.AvailableFrom, "availableFrom", fields)
	if len(fields) > 0 {
		return domain.Validation(fields)
	}
	app := domain.Application{
		Motivation: in.Motivation, HoursPerWeek: in.HoursPerWeek, PreferredDays: in.PreferredDays,
		CVFileID: in.CVFileID, ShareProfile: in.ShareProfile,
	}
	if from != nil {
		app.AvailableFrom = *from
	}
	created, err := h.Service.Apply(c.Context(), ActorOf(c), needID, app)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusCreated, toStudentApplication(created))
}

func (h Applications) Mine(c fiber.Ctx) error {
	list, err := h.Service.StudentApplications(c.Context(), ActorOf(c))
	if err != nil {
		return err
	}
	tab := c.Query("tab", "all")
	counts := fiber.Map{"all": 0, "active": 0, "closed": 0}
	out := []studentApplicationDTO{}
	for _, a := range list {
		group := "closed"
		if a.Active() || a.Status == domain.AppAccepted {
			group = "active"
		}
		counts["all"] = counts["all"].(int) + 1
		counts[group] = counts[group].(int) + 1
		if tab == "all" || tab == group {
			out = append(out, toStudentApplication(a))
		}
	}
	return c.JSON(fiber.Map{"data": out, "meta": fiber.Map{"counts": counts}})
}

func (h Applications) Withdraw(c fiber.Ctx) error {
	id, err := idParam(c, "applicationId")
	if err != nil {
		return err
	}
	a, err := h.Service.Withdraw(c.Context(), ActorOf(c), id)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, toStudentApplication(a))
}

type applicantSummaryDTO struct {
	ID                string    `json:"id"`
	Student           personDTO `json:"student"`
	MatchPercent      int       `json:"matchPercent"`
	Status            string    `json:"status"`
	MotivationExcerpt string    `json:"motivationExcerpt"`
	SubmittedAt       time.Time `json:"submittedAt"`
}

func excerpt(s string, n int) string {
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	return strings.TrimSpace(string([]rune(s)[:n-3])) + "..."
}

func toApplicantSummary(a domain.Application) applicantSummaryDTO {
	return applicantSummaryDTO{
		ID: a.ID, Student: toPerson(a.Student), MatchPercent: a.MatchPercent, Status: a.Status,
		MotivationExcerpt: excerpt(a.Motivation, 140), SubmittedAt: a.SubmittedAt.UTC(),
	}
}

type skillMatchDTO struct {
	Skill   string `json:"skill"`
	Matched bool   `json:"matched"`
}

type applicantDetailDTO struct {
	applicantSummaryDTO
	Motivation        string          `json:"motivation"`
	HoursPerWeek      int             `json:"hoursPerWeek"`
	AvailableFrom     string          `json:"availableFrom"`
	PreferredDays     []string        `json:"preferredDays"`
	SkillsAgainstNeed []skillMatchDTO `json:"skillsAgainstNeed"`
	CV                *fileMetaDTO    `json:"cv,omitempty"`
	Email             string          `json:"email,omitempty"`
	ShortlistedAt     *time.Time      `json:"shortlistedAt,omitempty"`
	DecidedAt         *time.Time      `json:"decidedAt,omitempty"`
	AgreementID       string          `json:"agreementId,omitempty"`
	DeclineReason     string          `json:"declineReason,omitempty"`
}

func toApplicantDetail(a domain.Application) applicantDetailDTO {
	matches := domain.SkillMatches(a.Skills, a.Need.Skills)
	skills := make([]skillMatchDTO, len(a.Need.Skills))
	for i, s := range a.Need.Skills {
		skills[i] = skillMatchDTO{Skill: s, Matched: matches[i]}
	}
	out := applicantDetailDTO{
		applicantSummaryDTO: toApplicantSummary(a),
		Motivation:          a.Motivation, HoursPerWeek: a.HoursPerWeek,
		AvailableFrom: a.AvailableFrom.Format(domain.DateLayout), PreferredDays: a.PreferredDays,
		SkillsAgainstNeed: skills, ShortlistedAt: utc(a.ShortlistedAt), DecidedAt: utc(a.DecidedAt), AgreementID: a.AgreementID,
		DeclineReason: a.DeclineReason,
	}
	if a.CV != nil {
		cv := toFileMeta(*a.CV)
		out.CV = &cv
	}
	if a.Status == domain.AppAccepted {
		out.Email = a.Email
	}
	return out
}

func (h Applications) Applicants(c fiber.Ctx) error {
	needID, err := idParam(c, "needId")
	if err != nil {
		return err
	}
	list, err := h.Service.Applicants(c.Context(), ActorOf(c), needID, c.Query("status"))
	if err != nil {
		return err
	}
	out := make([]applicantSummaryDTO, len(list))
	for i, a := range list {
		out[i] = toApplicantSummary(a)
	}
	return Data(c, fiber.StatusOK, out)
}

func (h Applications) Applicant(c fiber.Ctx) error {
	id, err := idParam(c, "applicationId")
	if err != nil {
		return err
	}
	a, err := h.Service.Applicant(c.Context(), ActorOf(c), id)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, toApplicantDetail(a))
}

func (h Applications) Decide(c fiber.Ctx) error {
	id, err := idParam(c, "applicationId")
	if err != nil {
		return err
	}
	var in struct {
		Action string `json:"action"`
		Reason string `json:"reason"`
	}
	if err := bind(c, &in); err != nil {
		return err
	}
	a, err := h.Service.Decide(c.Context(), ActorOf(c), id, in.Action, in.Reason)
	if err != nil {
		return err
	}
	out := fiber.Map{"application": toApplicantDetail(a)}
	if a.AgreementID != "" {
		out["agreementId"] = a.AgreementID
	}
	return Data(c, fiber.StatusOK, out)
}

func (h Applications) BulkDecide(c fiber.Ctx) error {
	var in struct {
		IDs    []string `json:"ids"`
		Action string   `json:"action"`
		Reason string   `json:"reason"`
	}
	if err := bind(c, &in); err != nil {
		return err
	}
	results, err := h.Service.BulkDecide(c.Context(), ActorOf(c), in.IDs, in.Action, in.Reason)
	if err != nil {
		return err
	}
	out := make([]fiber.Map, len(results))
	for i, r := range results {
		item := fiber.Map{"id": r.ID, "ok": r.OK}
		if r.ErrorCode != "" {
			item["errorCode"] = r.ErrorCode
		}
		out[i] = item
	}
	return Data(c, fiber.StatusOK, out)
}
