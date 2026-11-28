package domain

import (
	"regexp"
	"strings"
	"testing"
	"time"
)

var today = time.Date(2026, 11, 27, 0, 0, 0, 0, time.UTC)

func date(s string) *time.Time {
	t, _ := time.Parse(DateLayout, s)
	return &t
}

func TestSlug_KebabCaseWithRandomSuffix(t *testing.T) {
	s := Slug("Mapping student commuting patterns in Greater Jakarta!")
	if !regexp.MustCompile(`^mapping-student-commuting-patterns-in-greater-jakarta-[a-hj-km-np-z2-9]{4}$`).MatchString(s) {
		t.Fatalf("got %s", s)
	}
	long := Slug(strings.Repeat("word ", 40))
	if len(long) > 65 || strings.Contains(long, "--") {
		t.Fatalf("got %s", long)
	}
	if !strings.HasPrefix(Slug("Ápa?"), "pa-") {
		t.Fatalf("non-ASCII letters are dropped: %s", Slug("Ápa?"))
	}
}

func TestNextProjectStatus_F2_StateMachine(t *testing.T) {
	cases := []struct {
		from, to string
		ok       bool
	}{
		{ProjectOpen, ProjectOngoing, true},
		{ProjectOpen, ProjectClosed, true},
		{ProjectOngoing, ProjectClosed, true},
		{ProjectDraft, ProjectOngoing, false},
		{ProjectClosed, ProjectOpen, false},
		{ProjectOngoing, ProjectOpen, false},
	}
	for _, c := range cases {
		if _, ok := NextProjectStatus(c.from, c.to); ok != c.ok {
			t.Errorf("%s -> %s: got %v", c.from, c.to, ok)
		}
	}
}

func TestRecognitionText(t *testing.T) {
	r := Recognition{Acknowledgement: true, CoauthorCondition: "if the data chapter is published"}
	if got := r.Text(); got != "Named in acknowledgements, co-author if the data chapter is published." {
		t.Fatalf("got %q", got)
	}
	if (Recognition{}).Text() != "" {
		t.Fatal("empty recognition should have no text")
	}
}

func validAssistant() Need {
	return Need{
		Type: NeedAssistant, Title: "Research assistant, survey fieldwork",
		CreditRoles: []string{"visualization", "investigation"}, Skills: []string{"Python", "Survey design"},
		HoursPerWeek: 6, DurationWeeks: 8, Slots: 2, WorkMode: "both", ApplyBy: date("2026-12-10"),
		Recognition: Recognition{Acknowledgement: true}, InformantTarget: 99,
	}
}

func TestNormalizeNeed_F2_2_AssistantRequiresItsFields(t *testing.T) {
	n, fields := NormalizeNeed(validAssistant(), today)
	if len(fields) != 0 {
		t.Fatalf("valid assistant rejected: %v", fields)
	}
	if n.CreditRoles[0] != "investigation" || n.InformantTarget != 0 {
		t.Fatalf("roles must follow CRediT order and other types' fields must be dropped: %+v", n)
	}
	_, fields = NormalizeNeed(Need{Type: NeedAssistant, Title: "Assistant"}, today)
	for _, key := range []string{"creditRoles", "skills", "hoursPerWeek", "durationWeeks", "slots", "workMode", "applyBy"} {
		if fields[key] == "" {
			t.Errorf("missing error for %s", key)
		}
	}
	past := validAssistant()
	past.ApplyBy = date("2026-11-01")
	if _, fields := NormalizeNeed(past, today); fields["applyBy"] == "" {
		t.Error("apply-by in the past accepted for a new need")
	}
	tooMany := validAssistant()
	tooMany.CreditRoles = []string{"investigation", "investigation", "software", "validation", "methodology", "supervision"}
	if _, fields := NormalizeNeed(tooMany, today); fields["creditRoles"] == "" {
		t.Error("duplicate or too many roles accepted")
	}
}

func TestNormalizeNeed_F2_2_OtherTypesRequireTheirFields(t *testing.T) {
	cases := map[string][]string{
		NeedInformant: {"informantTarget", "sessionMinutes", "informantMode"},
		NeedFunds:     {"fundsTarget"},
		NeedResources: {"resourceItem", "resourceQtyNeeded"},
		"volunteer":   {"type"},
	}
	for typ, keys := range cases {
		_, fields := NormalizeNeed(Need{Type: typ, Title: "Need title"}, today)
		for _, key := range keys {
			if fields[key] == "" {
				t.Errorf("%s: missing error for %s", typ, key)
			}
		}
	}
	ok := []Need{
		{Type: NeedInformant, Title: "Commuters", InformantTarget: 20, SessionMinutes: 30, InformantMode: "online"},
		{Type: NeedFunds, Title: "Survey incentives", FundsTarget: 4_500_000},
		{Type: NeedResources, Title: "GPS loggers", ResourceItem: "GPS logger", ResourceQtyNeeded: 2},
	}
	for _, n := range ok {
		if _, fields := NormalizeNeed(n, today); len(fields) != 0 {
			t.Errorf("%s rejected: %v", n.Type, fields)
		}
	}
}

func TestNormalizeProject_F2_1_Limits(t *testing.T) {
	_, fields := NormalizeProject(Project{Title: "Map", StartDate: date("2026-12-01"), EndDate: date("2026-11-01")})
	if fields["title"] == "" || fields["endDate"] == "" {
		t.Fatalf("got %v", fields)
	}
}

func TestApplyByOutsideProject_F2_2_ApplyByStaysWithinProjectPeriod(t *testing.T) {
	p := Project{StartDate: date("2026-12-01"), EndDate: date("2027-01-26")}
	cases := map[string]bool{
		"2026-11-30": true,
		"2026-12-01": false,
		"2026-12-10": false,
		"2027-01-26": false,
		"2027-01-27": true,
	}
	for day, outside := range cases {
		n := validAssistant()
		n.ApplyBy = date(day)
		if got := ApplyByOutsideProject(n, p) != ""; got != outside {
			t.Errorf("%s: outside = %v, want %v", day, got, outside)
		}
	}
	n := validAssistant()
	n.ApplyBy = date("2030-01-01")
	if msg := ApplyByOutsideProject(n, Project{}); msg != "" {
		t.Errorf("project without dates must not limit apply-by: %q", msg)
	}
	informant := Need{Type: NeedInformant, ApplyBy: date("2030-01-01")}
	if msg := ApplyByOutsideProject(informant, p); msg != "" {
		t.Errorf("only assistant needs have an apply-by date: %q", msg)
	}
}
