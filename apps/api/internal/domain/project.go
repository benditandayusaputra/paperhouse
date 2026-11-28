package domain

import (
	"math/rand/v2"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

const (
	ProjectDraft   = "draft"
	ProjectOpen    = "open"
	ProjectOngoing = "ongoing"
	ProjectClosed  = "closed"

	NeedDraft  = "draft"
	NeedOpen   = "open"
	NeedFilled = "filled"
	NeedClosed = "closed"

	NeedAssistant = "assistant"
	NeedInformant = "informant"
	NeedFunds     = "funds"
	NeedResources = "resources"

	DateLayout = "2006-01-02"
)

var (
	ErrProjectHasNoNeeds = &Error{Code: "project_has_no_needs", Message: "Add at least one need before you publish."}
	ErrNeedHasApplicants = &Error{Code: "invalid_transition", Message: "This need has applications. Close it instead of deleting it."}
)

type Person struct {
	ID       string
	Name     string
	Title    string
	Program  string
	Semester int
	Campus   string
}

func (p Person) Initials() string { return User{Name: p.Name}.Initials() }

type Project struct {
	ID             string
	Slug           string
	OwnerID        string
	Owner          Person
	Title          string
	Abstract       string
	Faculty        string
	Program        string
	StartDate      *time.Time
	EndDate        *time.Time
	Status         string
	PublishedAt    *time.Time
	CoverFileID    string
	CreatedAt      time.Time
	UpdatedAt      time.Time
	NeedCount      int
	ApplicantCount int
	Needs          []Need
}

type OwnerCounters struct {
	OpenNeeds           int
	OpenNeedsProjects   int
	Applicants          int
	ApplicantsAssistant int
	LogsToVerify        int
	OldestWaiting       *time.Time
	AgreementsAwaiting  int
	DraftProjects       int
}

type Recognition struct {
	Acknowledgement   bool
	CoauthorCondition string
	Certificate       bool
}

func (r Recognition) Text() string {
	var parts []string
	if r.Acknowledgement {
		parts = append(parts, "named in acknowledgements")
	}
	if r.CoauthorCondition != "" {
		parts = append(parts, "co-author "+r.CoauthorCondition)
	}
	if r.Certificate {
		parts = append(parts, "certificate from the faculty")
	}
	if len(parts) == 0 {
		return ""
	}
	text := strings.Join(parts, ", ")
	first, size := utf8.DecodeRuneInString(text)
	return string(unicode.ToUpper(first)) + text[size:] + "."
}

type Need struct {
	ID                 string
	ProjectID          string
	Type               string
	Status             string
	Source             string
	Title              string
	Description        string
	CreditRoles        []string
	Skills             []string
	HoursPerWeek       int
	DurationWeeks      int
	Slots              int
	WorkMode           string
	ApplyBy            *time.Time
	Recognition        Recognition
	InformantTarget    int
	SessionMinutes     int
	InformantMode      string
	FundsTarget        int64
	ResourceItem       string
	ResourceQtyNeeded  int
	ResourceQtyOffered int
	FilledSlots        int
	FundingGoalID      string
	FundsPledged       int64
	ConsentSessionSlug string
	InformantConsented int
	CreatedAt          time.Time
}

func NormalizeProject(p Project) (Project, map[string]string) {
	fields := map[string]string{}
	p.Title = strings.TrimSpace(p.Title)
	p.Abstract = strings.TrimSpace(p.Abstract)
	p.Faculty = strings.TrimSpace(p.Faculty)
	p.Program = strings.TrimSpace(p.Program)
	if n := utf8.RuneCountInString(p.Title); n < 5 || n > 140 {
		fields["title"] = "Enter a title between 5 and 140 characters."
	}
	if utf8.RuneCountInString(p.Abstract) > 1500 {
		fields["abstract"] = "Use 1,500 characters or fewer."
	}
	if utf8.RuneCountInString(p.Faculty) > 80 {
		fields["faculty"] = "Use 80 characters or fewer."
	}
	if utf8.RuneCountInString(p.Program) > 80 {
		fields["program"] = "Use 80 characters or fewer."
	}
	if p.StartDate != nil && p.EndDate != nil && p.EndDate.Before(*p.StartDate) {
		fields["endDate"] = "End date must be on or after the start date."
	}
	return p, fields
}

func NormalizeNeed(n Need, today time.Time) (Need, map[string]string) {
	fields := map[string]string{}
	n.Title = strings.TrimSpace(n.Title)
	n.Description = strings.TrimSpace(n.Description)
	if n.Source == "" {
		n.Source = "form"
	}
	if n.Source != "form" && n.Source != "paste" {
		fields["source"] = "Unknown source."
	}
	if l := utf8.RuneCountInString(n.Title); l < 3 || l > 100 {
		fields["title"] = "Enter a title between 3 and 100 characters."
	}
	if utf8.RuneCountInString(n.Description) > 1000 {
		fields["description"] = "Use 1,000 characters or fewer."
	}
	kept := Need{
		ID: n.ID, ProjectID: n.ProjectID, Type: n.Type, Status: n.Status, Source: n.Source,
		Title: n.Title, Description: n.Description, FilledSlots: n.FilledSlots,
		ResourceQtyOffered: n.ResourceQtyOffered, CreatedAt: n.CreatedAt,
	}
	switch n.Type {
	case NeedAssistant:
		kept.CreditRoles = uniqueCreditRoles(n.CreditRoles)
		if len(kept.CreditRoles) < 1 || len(kept.CreditRoles) > 5 || len(kept.CreditRoles) != len(n.CreditRoles) {
			fields["creditRoles"] = "Choose 1 to 5 different CRediT roles."
		}
		kept.Skills = uniqueSkills(n.Skills)
		if len(kept.Skills) < 1 || len(kept.Skills) > 10 {
			fields["skills"] = "Add 1 to 10 skills."
		}
		for _, s := range kept.Skills {
			if l := utf8.RuneCountInString(s); l < 2 || l > 40 {
				fields["skills"] = "Each skill needs 2 to 40 characters."
			}
		}
		kept.HoursPerWeek = n.HoursPerWeek
		if n.HoursPerWeek < 1 || n.HoursPerWeek > 40 {
			fields["hoursPerWeek"] = "Enter between 1 and 40 hours."
		}
		kept.DurationWeeks = n.DurationWeeks
		if n.DurationWeeks < 1 || n.DurationWeeks > 52 {
			fields["durationWeeks"] = "Enter between 1 and 52 weeks."
		}
		kept.Slots = n.Slots
		if n.Slots < 1 || n.Slots > 20 {
			fields["slots"] = "Enter between 1 and 20 slots."
		}
		kept.WorkMode = n.WorkMode
		if !slices.Contains([]string{"onsite", "remote", "both"}, n.WorkMode) {
			fields["workMode"] = "Choose onsite, remote or both."
		}
		kept.ApplyBy = n.ApplyBy
		if n.ApplyBy == nil {
			fields["applyBy"] = "Choose an apply-by date."
		} else if n.ApplyBy.Before(today) && n.ID == "" {
			fields["applyBy"] = "Choose a date from today onwards."
		}
		kept.Recognition = n.Recognition
		kept.Recognition.CoauthorCondition = strings.TrimSpace(n.Recognition.CoauthorCondition)
		if utf8.RuneCountInString(kept.Recognition.CoauthorCondition) > 200 {
			fields["recognition.coauthorCondition"] = "Use 200 characters or fewer."
		}
	case NeedInformant:
		kept.InformantTarget = n.InformantTarget
		if n.InformantTarget < 1 || n.InformantTarget > 500 {
			fields["informantTarget"] = "Enter between 1 and 500 informants."
		}
		kept.SessionMinutes = n.SessionMinutes
		if n.SessionMinutes < 5 || n.SessionMinutes > 240 {
			fields["sessionMinutes"] = "Enter between 5 and 240 minutes."
		}
		kept.InformantMode = n.InformantMode
		if !slices.Contains([]string{"online", "onsite", "both"}, n.InformantMode) {
			fields["informantMode"] = "Choose online, onsite or both."
		}
	case NeedFunds:
		kept.FundsTarget = n.FundsTarget
		if n.FundsTarget < 10_000 || n.FundsTarget > 1_000_000_000 {
			fields["fundsTarget"] = "Enter between Rp10.000 and Rp1.000.000.000."
		}
	case NeedResources:
		kept.ResourceItem = strings.TrimSpace(n.ResourceItem)
		if l := utf8.RuneCountInString(kept.ResourceItem); l < 1 || l > 100 {
			fields["resourceItem"] = "Enter the item, up to 100 characters."
		}
		kept.ResourceQtyNeeded = n.ResourceQtyNeeded
		if n.ResourceQtyNeeded < 1 || n.ResourceQtyNeeded > 999 {
			fields["resourceQtyNeeded"] = "Enter a quantity between 1 and 999."
		}
	default:
		fields["type"] = "Choose assistant, informant, funds or resources."
	}
	return kept, fields
}

func ApplyByOutsideProject(n Need, p Project) string {
	if n.Type != NeedAssistant || n.ApplyBy == nil {
		return ""
	}
	if p.StartDate != nil && n.ApplyBy.Before(*p.StartDate) {
		return "Choose a date on or after the project start date."
	}
	if p.EndDate != nil && n.ApplyBy.After(*p.EndDate) {
		return "Choose a date on or before the project end date."
	}
	return ""
}

func uniqueCreditRoles(roles []string) []string {
	out := []string{}
	for _, r := range roles {
		if CreditRoleIndex(r) >= 0 && !slices.Contains(out, r) {
			out = append(out, r)
		}
	}
	slices.SortFunc(out, func(a, b string) int { return CreditRoleIndex(a) - CreditRoleIndex(b) })
	return out
}

func NextProjectStatus(current, target string) (string, bool) {
	switch {
	case current == ProjectOpen && (target == ProjectOngoing || target == ProjectClosed):
		return target, true
	case current == ProjectOngoing && target == ProjectClosed:
		return target, true
	}
	return current, false
}

const slugAlphabet = "abcdefghjkmnpqrstuvwxyz23456789"

func Slug(title string) string { return slugWith(title, 4) }

func PortfolioSlug(name string) string { return slugWith(name, 6) }

func slugWith(title string, n int) string {
	var b strings.Builder
	dash := false
	for _, r := range strings.ToLower(title) {
		switch {
		case r < 128 && (unicode.IsLetter(r) || unicode.IsDigit(r)):
			b.WriteRune(r)
			dash = false
		case b.Len() > 0 && !dash:
			b.WriteByte('-')
			dash = true
		}
	}
	base := strings.Trim(b.String(), "-")
	if len(base) > 60 {
		base = strings.TrimRight(base[:60], "-")
	}
	if base == "" {
		base = "project"
	}
	suffix := make([]byte, n)
	for i := range suffix {
		suffix[i] = slugAlphabet[rand.IntN(len(slugAlphabet))]
	}
	return base + "-" + string(suffix)
}
