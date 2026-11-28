package domain

import (
	"testing"
	"time"
)

func activeVersion() AgreementVersion {
	return AgreementVersion{
		No: 2, StartDate: *date("2026-10-26"), EndDate: *date("2026-12-20"),
		Roles: []RoleDegree{{"investigation", "lead"}, {"data_curation", "equal"}},
	}
}

func TestWeekMaths_F5_2(t *testing.T) {
	start := *date("2026-10-26")
	if WeekNoFor(start, *date("2026-10-26")) != 1 || WeekNoFor(start, *date("2026-11-01")) != 1 || WeekNoFor(start, *date("2026-11-02")) != 2 {
		t.Fatal("week numbers")
	}
	if WeekNoFor(start, *date("2026-10-25")) != 0 {
		t.Fatal("before the start is week 0")
	}
	w := WeekOf(start, 8)
	if w.Start.Format(DateLayout) != "2026-12-14" || w.End.Format(DateLayout) != "2026-12-20" || w.Due.Format(DateLayout) != "2026-12-18" {
		t.Fatalf("week 8: %+v", w)
	}
}

func TestNormalizeEntryVersion_F5_1_Limits(t *testing.T) {
	ok := EntryVersion{WorkDate: *date("2026-12-15"), Minutes: 330, Role: "investigation", Description: "Ran four interviews at Depok station.", EvidenceURL: "https://example.org/notes"}
	if _, fields := NormalizeEntryVersion(ok, activeVersion()); len(fields) != 0 {
		t.Fatalf("valid entry rejected: %v", fields)
	}
	bad := EntryVersion{WorkDate: *date("2027-06-01"), Minutes: 45, Role: "software", Description: "short", EvidenceURL: "http://example.org"}
	_, fields := NormalizeEntryVersion(bad, activeVersion())
	for _, key := range []string{"workDate", "minutes", "role", "description", "evidenceUrl"} {
		if fields[key] == "" {
			t.Errorf("no error for %s", key)
		}
	}
	early := ok
	early.WorkDate = *date("2026-10-20")
	if _, fields := NormalizeEntryVersion(early, activeVersion()); fields["workDate"] == "" {
		t.Error("date before the agreement accepted")
	}
}

func TestNormalizeEntryVersion_F5_1_AnyDateInsideTheAgreementPeriod(t *testing.T) {
	last := EntryVersion{WorkDate: *date("2026-12-20"), Minutes: 60, Role: "investigation", Description: "Planned the final interview round."}
	if _, fields := NormalizeEntryVersion(last, activeVersion()); len(fields) != 0 {
		t.Fatalf("the last day of the agreement was rejected: %v", fields)
	}
	after := last
	after.WorkDate = *date("2026-12-21")
	if _, fields := NormalizeEntryVersion(after, activeVersion()); fields["workDate"] == "" {
		t.Error("a date after the agreement was accepted")
	}
}

func TestEntryPayload_HashesEvidenceAndOmitsAbsent(t *testing.T) {
	at := time.Date(2026, 9, 9, 2, 10, 0, 0, time.UTC)
	v := EntryVersion{No: 1, WorkDate: *date("2026-10-27"), Minutes: 360, Role: "investigation", Description: "Drafted survey questions", VerifierName: "Dr. Rina Kartika", VerifiedAt: &at}
	p := EntryPayload(Entry{Code: "PH-REC-0001", WeekNo: 1, StudentID: "s"}, v, Agreement{Code: "PH-AGR-0012"}, 2, *date("2026-10-26"))
	if p["weekStart"] != "2026-10-26" || p["verifiedAt"] != "2026-09-09T02:10:00Z" || p["agreementVersion"] != 2 {
		t.Fatalf("%v", p)
	}
	if _, ok := p["evidenceUrlHash"]; ok {
		t.Fatal("absent evidence must be omitted")
	}
	v.EvidenceURL = "https://example.org/private"
	if h := EntryPayload(Entry{}, v, Agreement{}, 1, *date("2026-10-26"))["evidenceUrlHash"]; h == v.EvidenceURL || len(h.(string)) != 64 {
		t.Fatal("evidence links are stored as hashes only")
	}
}
