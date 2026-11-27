package domain

import (
	"fmt"
	"slices"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	AgreementDraft           = "draft"
	AgreementAwaitingStudent = "awaiting_student"
	AgreementChangeRequested = "change_requested"
	AgreementActive          = "active"
	AgreementEnded           = "ended"

	VersionDraft           = "draft"
	VersionSent            = "sent"
	VersionApproved        = "approved"
	VersionChangeRequested = "change_requested"
	VersionSuperseded      = "superseded"
)

var (
	ErrVersionConflict    = &Error{Code: "version_conflict", Message: "This version is no longer the latest. Reload to see the current one."}
	ErrAgreementNotActive = &Error{Code: "agreement_not_active", Message: "Agreement not active yet."}
	degrees               = []string{"lead", "equal", "supporting"}
)

type RoleDegree struct {
	Role   string
	Degree string
}

type AgreementVersion struct {
	ID                string
	AgreementID       string
	No                int
	Status            string
	Roles             []RoleDegree
	HoursPerWeek      int
	StartDate         time.Time
	EndDate           time.Time
	Recognition       Recognition
	CreatedBy         string
	CreatedAt         time.Time
	SentAt            *time.Time
	OwnerApprovedAt   *time.Time
	StudentApprovedAt *time.Time
	ChangeNote        string
	ChangeRequestedAt *time.Time
	Canonical         string
	ContentHash       string
	SigEd25519        []byte
	SigMLDSA          []byte
	KeyIDEd25519      string
	KeyIDMLDSA        string
	SignedAt          *time.Time
}

func (v AgreementVersion) WeekCount() int {
	days := int(v.EndDate.Sub(v.StartDate).Hours()/24) + 1
	return (days + 6) / 7
}

func (v AgreementVersion) HasRole(role string) bool {
	return slices.ContainsFunc(v.Roles, func(r RoleDegree) bool { return r.Role == role })
}

type Agreement struct {
	ID               string
	Code             string
	ApplicationID    string
	ProjectID        string
	OwnerID          string
	StudentID        string
	Status           string
	ActiveVersionNo  *int
	PendingVersionNo *int
	Project          Project
	NeedTitle        string
	Owner            Person
	Student          Person
	Versions         []AgreementVersion
}

func (a Agreement) Latest() AgreementVersion {
	return a.Versions[0]
}

func (a Agreement) Version(no int) (AgreementVersion, bool) {
	for _, v := range a.Versions {
		if v.No == no {
			return v, true
		}
	}
	return AgreementVersion{}, false
}

func (a Agreement) Active() (AgreementVersion, bool) {
	if a.ActiveVersionNo == nil {
		return AgreementVersion{}, false
	}
	return a.Version(*a.ActiveVersionNo)
}

func (a Agreement) Party(userID string) bool {
	return a.OwnerID == userID || a.StudentID == userID
}

func (a Agreement) DerivedStatus(today time.Time) string {
	if active, ok := a.Active(); ok {
		if today.After(active.EndDate.AddDate(0, 0, 7)) {
			return AgreementEnded
		}
		return AgreementActive
	}
	switch a.Latest().Status {
	case VersionSent:
		return AgreementAwaitingStudent
	case VersionChangeRequested:
		return AgreementChangeRequested
	}
	return AgreementDraft
}

func (a Agreement) InForce(today time.Time) (AgreementVersion, bool) {
	active, ok := a.Active()
	if !ok || a.DerivedStatus(today) != AgreementActive {
		return AgreementVersion{}, false
	}
	return active, true
}

func NormalizeAgreementVersion(v AgreementVersion) (AgreementVersion, map[string]string) {
	fields := map[string]string{}
	roles := []RoleDegree{}
	for _, r := range v.Roles {
		if CreditRoleIndex(r.Role) < 0 || !slices.Contains(degrees, r.Degree) {
			fields["roles"] = "Choose CRediT roles with a degree."
			continue
		}
		if slices.ContainsFunc(roles, func(x RoleDegree) bool { return x.Role == r.Role }) {
			fields["roles"] = "Each role can be listed once."
			continue
		}
		roles = append(roles, r)
	}
	if len(v.Roles) < 1 || len(v.Roles) > 5 {
		fields["roles"] = "Choose 1 to 5 roles."
	}
	slices.SortFunc(roles, func(a, b RoleDegree) int { return CreditRoleIndex(a.Role) - CreditRoleIndex(b.Role) })
	v.Roles = roles
	if v.HoursPerWeek < 1 || v.HoursPerWeek > 40 {
		fields["hoursPerWeek"] = "Enter between 1 and 40 hours."
	}
	switch {
	case v.StartDate.IsZero():
		fields["startDate"] = "Choose a start date."
	case v.EndDate.IsZero():
		fields["endDate"] = "Choose an end date."
	case v.EndDate.Before(v.StartDate):
		fields["endDate"] = "End date must be on or after the start date."
	case v.EndDate.After(v.StartDate.AddDate(0, 0, 364)):
		fields["endDate"] = "Keep the period within 52 weeks."
	}
	v.Recognition.CoauthorCondition = strings.TrimSpace(v.Recognition.CoauthorCondition)
	if utf8.RuneCountInString(v.Recognition.CoauthorCondition) > 200 {
		fields["recognition.coauthorCondition"] = "Use 200 characters or fewer."
	}
	return v, fields
}

func ValidChangeNote(note string) bool {
	n := utf8.RuneCountInString(strings.TrimSpace(note))
	return n >= 10 && n <= 500
}

type AgreementChange struct {
	Field  string
	Label  string
	Before string
	After  string
}

func HumanDate(t time.Time) string { return t.Format("2 Jan 2006") }

func rolesText(roles []RoleDegree) string {
	parts := make([]string, len(roles))
	for i, r := range roles {
		label := r.Role
		if i := CreditRoleIndex(r.Role); i >= 0 {
			label = CreditRoles[i].Label
		}
		parts[i] = fmt.Sprintf("%s (%s%s)", label, strings.ToUpper(r.Degree[:1]), r.Degree[1:])
	}
	return strings.Join(parts, ", ")
}

func AgreementDiff(before, after AgreementVersion) []AgreementChange {
	var out []AgreementChange
	add := func(field, label, b, a string) {
		if b != a {
			out = append(out, AgreementChange{Field: field, Label: label, Before: b, After: a})
		}
	}
	add("hoursPerWeek", "Weekly hours", fmt.Sprintf("%d h/week", before.HoursPerWeek), fmt.Sprintf("%d h/week", after.HoursPerWeek))
	add("startDate", "Start date", HumanDate(before.StartDate), HumanDate(after.StartDate))
	add("endDate", "End date", HumanDate(before.EndDate), HumanDate(after.EndDate))
	add("roles", "Roles", rolesText(before.Roles), rolesText(after.Roles))
	add("recognition", "Recognition", before.Recognition.Text(), after.Recognition.Text())
	return out
}

func FirstFridayOnOrAfter(t time.Time) time.Time {
	return t.AddDate(0, 0, (int(time.Friday)-int(t.Weekday())+7)%7)
}

func AgreementPayload(a Agreement, v AgreementVersion) map[string]any {
	roles := make([]map[string]any, len(v.Roles))
	for i, r := range v.Roles {
		roles[i] = map[string]any{"role": r.Role, "degree": r.Degree}
	}
	p := map[string]any{
		"v": 1, "kind": "agreement", "code": a.Code, "version": v.No,
		"projectId": a.ProjectID, "ownerId": a.OwnerID, "studentId": a.StudentID,
		"roles": roles, "hoursPerWeek": v.HoursPerWeek,
		"startDate": v.StartDate.Format(DateLayout), "endDate": v.EndDate.Format(DateLayout),
	}
	if text := v.Recognition.Text(); text != "" {
		p["recognition"] = text
	}
	if v.OwnerApprovedAt != nil {
		p["ownerApprovedAt"] = v.OwnerApprovedAt.UTC().Format(time.RFC3339)
	}
	if v.StudentApprovedAt != nil {
		p["studentApprovedAt"] = v.StudentApprovedAt.UTC().Format(time.RFC3339)
	}
	return p
}

type Notification struct {
	ID        string
	UserID    string
	Kind      string
	Tone      string
	Title     string
	Body      string
	Link      string
	ReadAt    *time.Time
	CreatedAt time.Time
}
