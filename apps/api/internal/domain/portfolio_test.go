package domain

import (
	"encoding/json"
	"strings"
	"testing"
	"time"
)

func portfolioFixture(minutes int, status string) (User, []PortfolioItem) {
	two := 2
	at := time.Date(2026, 11, 3, 2, 10, 0, 0, time.UTC)
	a := Agreement{
		ID: "agr", Code: "PH-AGR-0012", ProjectID: "proj", ActiveVersionNo: &two,
		Project: Project{Title: "Mapping student commuting patterns in Greater Jakarta"},
		Owner:   Person{Name: "Dr. Rina Kartika", Title: "Lecturer in Information Systems"},
		Versions: []AgreementVersion{{No: 2, HoursPerWeek: 6, StartDate: *date("2026-10-26"), EndDate: *date("2026-12-20"),
			Roles:       []RoleDegree{{"investigation", "lead"}, {"data_curation", "equal"}, {"visualization", "supporting"}},
			Recognition: Recognition{Acknowledgement: true}}},
	}
	week := func(no, mins int, verified bool) PortfolioItem {
		v := EntryVersion{No: 1, Minutes: mins, Role: "visualization", Description: "Drew route maps for 3 commuting corridors", Status: status}
		if verified {
			v.VerifierName, v.VerifiedAt = "Dr. Rina Kartika", &at
		}
		return PortfolioItem{Entry: Entry{Code: "PH-REC-000" + string(rune('0'+no)), WeekNo: no, Versions: []EntryVersion{v}}, Agreement: a}
	}
	student := User{ID: "stu", Name: "Nadia Putri", Program: "Information Systems", Semester: 5, Campus: "Universitas Demo Nusantara"}
	return student, []PortfolioItem{week(6, minutes, status == EntryVerified), week(1, 360, true)}
}

func TestBuildPortfolioPayload_SPEC9_3_ShapeAndOrdering(t *testing.T) {
	student, items := portfolioFixture(360, EntryVerified)
	p := BuildPortfolioPayload(student, items, "nadia-putri-7f3k9q", time.Date(2026, 10, 28, 9, 42, 0, 0, time.UTC))
	if p.SignedAt != "2026-10-28T09:42:00Z" || len(p.Projects) != 1 || p.Projects[0].Entries[0].WeekNo != 1 {
		t.Fatalf("%+v", p)
	}
	if p.Totals != (PayloadTotals{Projects: 1, Minutes: 720, Roles: 3, Entries: 2}) {
		t.Fatalf("totals %+v", p.Totals)
	}
	raw, _ := json.Marshal(p)
	if strings.Contains(string(raw), "email") || strings.Contains(string(raw), "evidence") {
		t.Fatal("emails and evidence never enter the payload")
	}
	if p.Projects[0].Agreement.Recognition != "Named in acknowledgements." || p.Student.Faculty != "" {
		t.Fatalf("%+v", p.Projects[0].Agreement)
	}
}

func TestPortfolioDiff_F5_AC2_HoursChangedAfterSigning(t *testing.T) {
	student, items := portfolioFixture(360, EntryVerified)
	signedAt := time.Date(2026, 10, 28, 9, 42, 0, 0, time.UTC)
	signed, _ := json.Marshal(BuildPortfolioPayload(student, items, "s", signedAt))
	student, items = portfolioFixture(540, EntryPending)
	current, _ := json.Marshal(BuildPortfolioPayload(student, items, "s", signedAt))
	diff := PortfolioDiff(string(signed), string(current))
	if len(diff) != 1 {
		t.Fatalf("expected one change, got %+v", diff)
	}
	d := diff[0]
	if d.Label != "Hours" || d.Before != "6 h" || d.After != "9 h" || d.Path != "projects[0].entries[1].minutes" ||
		d.Context != "Mapping student commuting patterns in Greater Jakarta · Week 6 · 30 Nov to 6 Dec" {
		t.Fatalf("%+v", d)
	}
}

func TestPortfolioDiff_EntryRemoved(t *testing.T) {
	student, items := portfolioFixture(360, EntryVerified)
	at := time.Now()
	signed, _ := json.Marshal(BuildPortfolioPayload(student, items, "s", at))
	current, _ := json.Marshal(BuildPortfolioPayload(student, items[:1], "s", at))
	diff := PortfolioDiff(string(signed), string(current))
	if len(diff) != 1 || diff[0].Label != "Record removed" {
		t.Fatalf("%+v", diff)
	}
}

func TestPortfolioSlug(t *testing.T) {
	if s := PortfolioSlug("Nadia Putri"); len(s) != len("nadia-putri-")+6 || !strings.HasPrefix(s, "nadia-putri-") {
		t.Fatal(s)
	}
}
