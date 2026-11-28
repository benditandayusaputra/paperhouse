package domain

import (
	"strings"
	"testing"
	"time"
)

func TestMatchPercent_F3_2_Formula(t *testing.T) {
	nadia := []string{"Python", "Survey design", "Data cleaning", "Figma"}
	cases := []struct {
		name          string
		student       []string
		program, need string
		needSkills    []string
		want          int
	}{
		{"all skills and same program", nadia, "Information Systems", "information  systems", []string{"python", "survey design"}, 100},
		{"prefix words match", []string{"Python"}, "", "", []string{"Python basics"}, 100},
		{"shorter need skill matches longer student skill", []string{"Python basics"}, "", "", []string{"python"}, 100},
		{"half the skills, other program", nadia, "Information Systems", "Psychology", []string{"Python", "R"}, 40},
		{"no skills listed counts as full", nil, "IS", "", nil, 100},
		{"nothing matches, program matches", nadia, "IS", "IS", []string{"Welding", "CAD"}, 20},
		{"one of three rounds half up", []string{"A1"}, "", "x", []string{"A1", "B2", "C3"}, 27},
		{"word boundary, not substring", []string{"Py"}, "", "", []string{"Python"}, 20},
	}
	for _, c := range cases {
		if got := MatchPercent(c.student, c.program, c.needSkills, c.need); got != c.want {
			t.Errorf("%s: got %d, want %d", c.name, got, c.want)
		}
	}
}

func TestNextApplicationStatus_F3_4_StateMachine(t *testing.T) {
	cases := []struct {
		from, action, want string
		ok                 bool
	}{
		{AppSubmitted, "shortlist", AppShortlisted, true},
		{AppShortlisted, "shortlist", AppShortlisted, false},
		{AppShortlisted, "accept", AppAccepted, true},
		{AppSubmitted, "decline", AppDeclined, true},
		{AppSubmitted, "withdraw", AppWithdrawn, true},
		{AppAccepted, "withdraw", AppAccepted, false},
		{AppDeclined, "accept", AppDeclined, false},
		{AppSubmitted, "approve", AppSubmitted, false},
	}
	for _, c := range cases {
		got, ok := NextApplicationStatus(c.from, c.action)
		if got != c.want || ok != c.ok {
			t.Errorf("%s --%s--> got %s %v", c.from, c.action, got, ok)
		}
	}
}

func TestNormalizeApplication_F3_3_Limits(t *testing.T) {
	_, fields := NormalizeApplication(Application{Motivation: "too short", PreferredDays: []string{"monday"}})
	for _, key := range []string{"motivation", "hoursPerWeek", "availableFrom", "preferredDays", "shareProfile"} {
		if fields[key] == "" {
			t.Errorf("missing error for %s", key)
		}
	}
	ok := Application{
		Motivation: "I ran a 200-person survey for my statistics course.", HoursPerWeek: 6,
		AvailableFrom: time.Now(), PreferredDays: []string{"saturday", "weekdays"}, ShareProfile: true,
	}
	got, fields := NormalizeApplication(ok)
	if len(fields) != 0 || got.PreferredDays[0] != "weekdays" {
		t.Fatalf("%v %v", got.PreferredDays, fields)
	}
}

func TestAgreementPeriod_FromProjectAndDuration(t *testing.T) {
	today := time.Date(2026, 11, 27, 0, 0, 0, 0, time.UTC)
	start, end := AgreementPeriod(Project{StartDate: date("2026-12-01"), EndDate: date("2027-06-30")}, Need{DurationWeeks: 8}, today)
	if start.Format(DateLayout) != "2026-12-01" || end.Format(DateLayout) != "2027-01-25" {
		t.Fatalf("%s %s", start.Format(DateLayout), end.Format(DateLayout))
	}
	start, end = AgreementPeriod(Project{EndDate: date("2026-12-10")}, Need{DurationWeeks: 8}, today)
	if start != today || end.Format(DateLayout) != "2026-12-10" {
		t.Fatalf("project end should cap: %s %s", start.Format(DateLayout), end.Format(DateLayout))
	}
}

func TestNormalizeDeclineReason_F3_4_DeclineNeedsAReason(t *testing.T) {
	if _, fields := NormalizeDeclineReason("decline", "  no "); fields["reason"] == "" {
		t.Error("a 2-character reason was accepted")
	}
	if _, fields := NormalizeDeclineReason("decline", strings.Repeat("a", 501)); fields["reason"] == "" {
		t.Error("a 501-character reason was accepted")
	}
	if got, fields := NormalizeDeclineReason("decline", "  Slots are filled.  "); fields != nil || got != "Slots are filled." {
		t.Errorf("valid reason: %q %v", got, fields)
	}
	if got, fields := NormalizeDeclineReason("accept", "ignored"); fields != nil || got != "" {
		t.Errorf("only declines keep a reason: %q %v", got, fields)
	}
}
