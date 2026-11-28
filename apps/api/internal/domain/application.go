package domain

import (
	"slices"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	AppSubmitted   = "submitted"
	AppShortlisted = "shortlisted"
	AppAccepted    = "accepted"
	AppDeclined    = "declined"
	AppWithdrawn   = "withdrawn"
)

var (
	ErrCannotApplyOwnProject = &Error{Code: "cannot_apply_own_project", Message: "You cannot apply to your own project."}
	ErrAlreadyApplied        = &Error{Code: "already_applied", Message: "You already applied to this need."}
	ErrNoSlotsLeft           = &Error{Code: "no_slots_left", Message: "All slots for this need are filled."}
	ErrNeedNotOpen           = &Error{Code: "invalid_transition", Message: "This need is not taking applications."}
)

type Application struct {
	ID            string
	NeedID        string
	StudentID     string
	Status        string
	Motivation    string
	HoursPerWeek  int
	AvailableFrom time.Time
	PreferredDays []string
	CVFileID      string
	ShareProfile  bool
	MatchPercent  int
	SubmittedAt   time.Time
	ShortlistedAt *time.Time
	DecidedAt     *time.Time
	WithdrawnAt   *time.Time
	AgreementID   string
	DeclineReason string

	Need    Need
	Project Project
	Student Person
	Email   string
	Skills  []string
	CV      *File
}

func NormalizeDeclineReason(action, reason string) (string, map[string]string) {
	if action != "decline" {
		return "", nil
	}
	reason = strings.TrimSpace(reason)
	if l := utf8.RuneCountInString(reason); l < 5 || l > 500 {
		return "", map[string]string{"reason": "Write a reason between 5 and 500 characters."}
	}
	return reason, nil
}

func (a Application) Active() bool {
	return a.Status == AppSubmitted || a.Status == AppShortlisted
}

func NextApplicationStatus(current, action string) (string, bool) {
	if current != AppSubmitted && current != AppShortlisted {
		return current, false
	}
	switch action {
	case "shortlist":
		return AppShortlisted, current == AppSubmitted
	case "accept":
		return AppAccepted, true
	case "decline":
		return AppDeclined, true
	case "withdraw":
		return AppWithdrawn, true
	}
	return current, false
}

func NormalizeApplication(a Application) (Application, map[string]string) {
	fields := map[string]string{}
	a.Motivation = strings.TrimSpace(a.Motivation)
	if n := utf8.RuneCountInString(a.Motivation); n < 30 || n > 500 {
		fields["motivation"] = "Write 30 to 500 characters."
	}
	if a.HoursPerWeek < 1 || a.HoursPerWeek > 40 {
		fields["hoursPerWeek"] = "Enter between 1 and 40 hours."
	}
	if a.AvailableFrom.IsZero() {
		fields["availableFrom"] = "Choose the date you can start."
	}
	days := []string{}
	for _, d := range []string{"weekdays", "saturday", "sunday"} {
		if slices.Contains(a.PreferredDays, d) {
			days = append(days, d)
		}
	}
	if len(days) == 0 || len(days) != len(a.PreferredDays) {
		fields["preferredDays"] = "Choose weekdays, Saturday or Sunday."
	}
	a.PreferredDays = days
	if !a.ShareProfile {
		fields["shareProfile"] = "Agree to share your profile with the owner."
	}
	return a, fields
}

func normaliseSkill(s string) string {
	return strings.Join(strings.Fields(strings.ToLower(s)), " ")
}

func skillMatches(a, b string) bool {
	wa, wb := strings.Fields(normaliseSkill(a)), strings.Fields(normaliseSkill(b))
	if len(wa) == 0 || len(wb) == 0 {
		return false
	}
	if len(wa) > len(wb) {
		wa, wb = wb, wa
	}
	return slices.Equal(wa, wb[:len(wa)])
}

func SkillMatches(studentSkills, needSkills []string) []bool {
	out := make([]bool, len(needSkills))
	for i, need := range needSkills {
		out[i] = slices.ContainsFunc(studentSkills, func(s string) bool { return skillMatches(s, need) })
	}
	return out
}

func MatchPercent(studentSkills []string, studentProgram string, needSkills []string, needProgram string) int {
	s := 1.0
	if len(needSkills) > 0 {
		matched := 0
		for _, ok := range SkillMatches(studentSkills, needSkills) {
			if ok {
				matched++
			}
		}
		s = float64(matched) / float64(len(needSkills))
	}
	p := 0.0
	if normaliseSkill(needProgram) == "" || normaliseSkill(needProgram) == normaliseSkill(studentProgram) {
		p = 1
	}
	return int(100*(0.8*s+0.2*p) + 0.5 + 1e-9)
}

func AgreementPeriod(project Project, need Need, today time.Time) (time.Time, time.Time) {
	start := today
	if project.StartDate != nil && project.StartDate.After(today) {
		start = *project.StartDate
	}
	end := start.AddDate(0, 0, max(need.DurationWeeks, 1)*7-1)
	if project.EndDate != nil && project.EndDate.After(start) && project.EndDate.Before(end) {
		end = *project.EndDate
	}
	if limit := start.AddDate(0, 0, 364); end.After(limit) {
		end = limit
	}
	return start, end
}

type File struct {
	ID          string
	OwnerID     string
	Purpose     string
	Name        string
	Mime        string
	SizeBytes   int64
	SHA256      string
	StoragePath string
	CreatedAt   time.Time
}

type NewAgreement struct {
	ID            string
	ApplicationID string
	ProjectID     string
	OwnerID       string
	StudentID     string
	VersionID     string
	HoursPerWeek  int
	StartDate     time.Time
	EndDate       time.Time
	Recognition   Recognition
	Roles         []string
}

type NeedCard struct {
	Need          Need
	Project       Project
	MatchPercent  *int
	MyApplication *Application
}

type ExploreFilter struct {
	Query    string
	Types    []string
	Skill    string
	MaxHours int
	MaxWeeks int
	Faculty  string
	WorkMode string
	Sort     string
}
