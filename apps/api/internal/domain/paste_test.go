package domain

import (
	"strings"
	"testing"
	"time"
)

func TestRedact_F7_2_RemovesContactsBeforeSending(t *testing.T) {
	in := "Looking for 1 research assistant. DM Fajar 0812-3456-7890 or +62 812 3456 7890.\n" +
		"Email rina.kartika@demo.ac.id, form at https://forms.gle/abc and www.example.com/x\n" +
		"Hubungi Bu Rina di kantor\nCP: Fajar\nwa 08123456789\nTugas: survei."
	out := RedactMessage(in)
	for _, leaked := range []string{"0812", "+62", "rina.kartika", "forms.gle", "example.com", "Hubungi", "CP:", "wa 0812"} {
		if strings.Contains(out, leaked) {
			t.Fatalf("%q survived redaction: %s", leaked, out)
		}
	}
	if !strings.Contains(out, "Looking for 1 research assistant") || !strings.Contains(out, "Tugas: survei.") {
		t.Fatalf("redaction removed content: %s", out)
	}
}

func TestNormalizeDraft_F7_3_InvalidFieldsBecomeEmptyWithReason(t *testing.T) {
	str := func(s string) *string { return &s }
	num := func(n int) *int { return &n }
	today := time.Date(2026, 8, 1, 0, 0, 0, 0, time.UTC)
	got := NormalizeDraft(ModelDraft{
		Type:          ModelField[string]{Value: str("Assistant"), SourcePhrase: "asisten riset"},
		CreditRoles:   ModelField[[]string]{Value: &[]string{"investigation", "magic", "data_curation"}},
		HoursPerWeek:  ModelField[int]{Value: num(90)},
		DurationWeeks: ModelField[int]{MissingReason: "The message has no duration"},
		ApplyBy:       ModelField[string]{Value: str("08-29")},
		StartDate:     ModelField[string]{Value: str("02-30")},
	}, today)
	if got["type"].Value != "assistant" || got["type"].SourcePhrase != "asisten riset" {
		t.Fatalf("type: %+v", got["type"])
	}
	if roles := got["creditRoles"].Value.([]string); len(roles) != 2 || roles[1] != "data_curation" {
		t.Fatalf("roles: %+v", got["creditRoles"])
	}
	if got["hoursPerWeek"].Value != nil || got["hoursPerWeek"].MissingReason != "Could not read this field" {
		t.Fatalf("hours: %+v", got["hoursPerWeek"])
	}
	if got["durationWeeks"].MissingReason != "The message has no duration" || got["applyBy"].Value != "2026-08-29" {
		t.Fatalf("duration and date: %+v %+v", got["durationWeeks"], got["applyBy"])
	}
	late := NormalizeDraft(ModelDraft{ApplyBy: ModelField[string]{Value: str("07-15")}}, today)
	if late["applyBy"].Value != "2027-07-15" {
		t.Fatalf("past month-day should roll to next year: %+v", late["applyBy"])
	}
	if got["startDate"].Value != nil || got["title"].MissingReason == "" {
		t.Fatalf("bad date and missing title: %+v %+v", got["startDate"], got["title"])
	}
}
