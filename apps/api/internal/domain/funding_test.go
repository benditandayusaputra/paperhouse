package domain

import (
	"errors"
	"testing"
	"time"
)

func TestProgress_F9_3_PercentFloorBarCapAndRemaining(t *testing.T) {
	cases := []struct {
		pledged, target int64
		percent, bar    int
		remaining       int64
	}{
		{0, 1_000_000, 0, 0, 1_000_000},
		{333_333, 1_000_000, 33, 33, 666_667},
		{1_000_000, 1_000_000, 100, 100, 0},
		{1_500_000, 1_000_000, 150, 100, 0},
	}
	for _, c := range cases {
		p := FundingGoal{TargetAmount: c.target, Pledged: c.pledged, Supporters: 2}.Progress()
		if p.Percent != c.percent || p.BarPercent != c.bar || p.Remaining != c.remaining || p.Supporters != 2 {
			t.Fatalf("%d of %d: %+v", c.pledged, c.target, p)
		}
	}
}

func TestPledge_F9_2_RequiresSimulationAcknowledgement(t *testing.T) {
	p := Pledge{Amount: 100_000, DisplayName: "Alumni 2019", SupporterType: "alumni"}
	if _, err := NormalizePledge(p, false); !errors.Is(err, ErrSimulationNotAcknowledged) {
		t.Fatalf("unacknowledged: %v", err)
	}
	if _, err := NormalizePledge(p, true); err != nil {
		t.Fatalf("valid: %v", err)
	}
}

func TestPledge_F9_2_AmountNameAndTypeLimits(t *testing.T) {
	_, err := NormalizePledge(Pledge{Amount: 5_000, SupporterType: "bank"}, true)
	var de *Error
	if !errors.As(err, &de) || de.Fields["amount"] == "" || de.Fields["displayName"] == "" || de.Fields["supporterType"] == "" {
		t.Fatalf("limits: %v", err)
	}
	anon, err := NormalizePledge(Pledge{Amount: 100_000, Anonymous: true, DisplayName: "Hidden", SupporterType: "other"}, true)
	if err != nil || anon.DisplayName != "" || anon.PublicName() != "Anonymous" {
		t.Fatalf("anonymous: %+v %v", anon, err)
	}
}

func TestGoal_F9_1_Validation(t *testing.T) {
	today := time.Date(2026, 11, 27, 0, 0, 0, 0, time.UTC)
	_, fields := NormalizeGoal(FundingGoal{Title: "x", TargetAmount: 1, OpenUntil: today.AddDate(0, 0, -1)}, today)
	if fields["title"] == "" || fields["targetAmount"] == "" || fields["openUntil"] == "" {
		t.Fatalf("fields: %v", fields)
	}
	g, fields := NormalizeGoal(FundingGoal{Title: " GPS loggers ", TargetAmount: 2_000_000, OpenUntil: today}, today)
	if len(fields) != 0 || g.Title != "GPS loggers" || g.Status != GoalOpen || !g.AcceptsPledges(today) || g.AcceptsPledges(today.AddDate(0, 0, 1)) {
		t.Fatalf("valid goal: %+v %v", g, fields)
	}
}
