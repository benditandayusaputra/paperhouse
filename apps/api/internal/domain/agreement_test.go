package domain

import (
	"testing"
	"time"
)

func ver(no int, status string, hours int, start, end string) AgreementVersion {
	return AgreementVersion{No: no, Status: status, HoursPerWeek: hours, StartDate: *date(start), EndDate: *date(end),
		Roles: []RoleDegree{{"investigation", "lead"}}}
}

func TestAgreement_F4_4_PreviousVersionStaysInForce(t *testing.T) {
	one := 1
	a := Agreement{ActiveVersionNo: &one, Versions: []AgreementVersion{
		ver(2, VersionSent, 6, "2026-10-26", "2026-12-20"),
		ver(1, VersionApproved, 8, "2026-10-26", "2026-12-20"),
	}}
	today := time.Date(2026, 11, 27, 0, 0, 0, 0, time.UTC)
	inForce, ok := a.InForce(today)
	if !ok || inForce.No != 1 || inForce.HoursPerWeek != 8 || a.DerivedStatus(today) != AgreementActive {
		t.Fatalf("v1 must stay in force while v2 is pending: %+v %v", inForce, ok)
	}
	if a.DerivedStatus(time.Date(2026, 12, 28, 0, 0, 0, 0, time.UTC)) != AgreementEnded {
		t.Fatal("agreement should end 7 days after the end date")
	}
}

func TestAgreement_F4_AC1_NotActiveUntilBothApproved(t *testing.T) {
	a := Agreement{Versions: []AgreementVersion{ver(1, VersionSent, 8, "2026-10-26", "2026-12-20")}}
	if _, ok := a.InForce(time.Now()); ok || a.DerivedStatus(time.Now()) != AgreementAwaitingStudent {
		t.Fatal("a version approved only by the owner must not be in force")
	}
}

func TestNormalizeAgreementVersion_SPEC8_5_Rules(t *testing.T) {
	v := AgreementVersion{
		Roles:        []RoleDegree{{"visualization", "supporting"}, {"investigation", "lead"}, {"investigation", "equal"}, {"cooking", "lead"}},
		HoursPerWeek: 41, StartDate: *date("2026-10-26"), EndDate: *date("2027-10-27"),
	}
	got, fields := NormalizeAgreementVersion(v)
	if fields["roles"] == "" || fields["hoursPerWeek"] == "" || fields["endDate"] == "" {
		t.Fatalf("got %v", fields)
	}
	if len(got.Roles) != 2 || got.Roles[0].Role != "investigation" {
		t.Fatalf("roles must be unique and in CRediT order: %+v", got.Roles)
	}
}

func TestAgreementDiff_F4_5_WhatChanged(t *testing.T) {
	before := ver(1, VersionApproved, 8, "2026-10-26", "2026-12-20")
	after := ver(2, VersionSent, 6, "2026-10-26", "2026-12-20")
	after.Roles = []RoleDegree{{"investigation", "lead"}, {"data_curation", "equal"}}
	changes := AgreementDiff(before, after)
	if len(changes) != 2 || changes[0].Before != "8 h/week" || changes[0].After != "6 h/week" ||
		changes[1].After != "Investigation (Lead), Data curation (Equal)" {
		t.Fatalf("got %+v", changes)
	}
}

func TestAgreementPayload_OmitsAbsentFields(t *testing.T) {
	v := ver(2, VersionApproved, 6, "2026-10-26", "2026-12-20")
	p := AgreementPayload(Agreement{Code: "PH-AGR-0012"}, v)
	if _, ok := p["recognition"]; ok {
		t.Fatal("empty recognition must be omitted")
	}
	if p["startDate"] != "2026-10-26" || p["version"] != 2 || p["kind"] != "agreement" {
		t.Fatalf("got %v", p)
	}
}

func TestFirstFridayOnOrAfter(t *testing.T) {
	if got := FirstFridayOnOrAfter(*date("2026-10-26")).Format(DateLayout); got != "2026-10-30" {
		t.Fatal(got)
	}
	if got := FirstFridayOnOrAfter(*date("2026-10-30")).Format(DateLayout); got != "2026-10-30" {
		t.Fatal(got)
	}
}

func TestVersionWeekCount(t *testing.T) {
	if n := ver(1, VersionDraft, 6, "2026-10-26", "2026-12-20").WeekCount(); n != 8 {
		t.Fatalf("got %d", n)
	}
}
