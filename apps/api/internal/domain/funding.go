package domain

import (
	"strings"
	"time"
	"unicode/utf8"
)

const (
	GoalOpen   = "open"
	GoalClosed = "closed"

	AuditPledgeSimulated = "pledge_simulated"
)

var ErrSimulationNotAcknowledged = &Error{Code: "simulation_not_acknowledged", Message: "Confirm that this pledge is a simulation."}

var SupporterTypes = []string{"alumni", "lab", "small_sponsor", "other"}

type FundingGoal struct {
	ID           string
	NeedID       string
	ProjectID    string
	Title        string
	Purpose      string
	TargetAmount int64
	OpenUntil    time.Time
	Status       string
	CreatedAt    time.Time
	Pledged      int64
	Supporters   int
}

type FundingProgress struct {
	Pledged    int64
	Percent    int
	BarPercent int
	Remaining  int64
	Supporters int
}

func (g FundingGoal) Progress() FundingProgress {
	p := FundingProgress{Pledged: g.Pledged, Supporters: g.Supporters, Remaining: max(0, g.TargetAmount-g.Pledged)}
	if g.TargetAmount > 0 {
		p.Percent = int(100 * g.Pledged / g.TargetAmount)
	}
	p.BarPercent = min(p.Percent, 100)
	return p
}

func (g FundingGoal) AcceptsPledges(today time.Time) bool {
	return g.Status == GoalOpen && !today.After(g.OpenUntil)
}

func NormalizeGoal(g FundingGoal, today time.Time) (FundingGoal, map[string]string) {
	fields := map[string]string{}
	g.Title = strings.TrimSpace(g.Title)
	g.Purpose = strings.TrimSpace(g.Purpose)
	if n := utf8.RuneCountInString(g.Title); n < 3 || n > 120 {
		fields["title"] = "Enter a title between 3 and 120 characters."
	}
	if utf8.RuneCountInString(g.Purpose) > 300 {
		fields["purpose"] = "Use 300 characters or fewer."
	}
	if g.TargetAmount < 10_000 || g.TargetAmount > 1_000_000_000 {
		fields["targetAmount"] = "Choose a target between Rp10.000 and Rp1.000.000.000."
	}
	if g.OpenUntil.IsZero() || g.OpenUntil.Before(today) {
		fields["openUntil"] = "Choose today or a later date."
	}
	if g.Status == "" {
		g.Status = GoalOpen
	}
	if g.Status != GoalOpen && g.Status != GoalClosed {
		fields["status"] = "Choose open or closed."
	}
	return g, fields
}

type Pledge struct {
	ID            string
	GoalID        string
	Amount        int64
	DisplayName   string
	Anonymous     bool
	SupporterType string
	Message       string
	IPHash        string
	CreatedAt     time.Time
}

func (p Pledge) PublicName() string {
	if p.Anonymous || p.DisplayName == "" {
		return "Anonymous"
	}
	return p.DisplayName
}

func NormalizePledge(p Pledge, acknowledged bool) (Pledge, error) {
	if !acknowledged {
		return p, ErrSimulationNotAcknowledged
	}
	fields := map[string]string{}
	p.DisplayName = strings.TrimSpace(p.DisplayName)
	p.Message = strings.TrimSpace(p.Message)
	if p.Anonymous {
		p.DisplayName = ""
	}
	if p.Amount < 10_000 || p.Amount > 100_000_000 {
		fields["amount"] = "Choose an amount between Rp10.000 and Rp100.000.000."
	}
	if !p.Anonymous && p.DisplayName == "" {
		fields["displayName"] = "Enter a name or pledge anonymously."
	}
	if utf8.RuneCountInString(p.DisplayName) > 80 {
		fields["displayName"] = "Use 80 characters or fewer."
	}
	if utf8.RuneCountInString(p.Message) > 200 {
		fields["message"] = "Use 200 characters or fewer."
	}
	valid := false
	for _, t := range SupporterTypes {
		valid = valid || t == p.SupporterType
	}
	if !valid {
		fields["supporterType"] = "Choose who you are pledging as."
	}
	if len(fields) > 0 {
		return p, Validation(fields)
	}
	return p, nil
}
