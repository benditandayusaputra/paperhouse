package domain

import (
	"crypto/sha256"
	"encoding/hex"
	"net/url"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	EntryDraft    = "draft"
	EntryPending  = "pending"
	EntryVerified = "verified"
	EntryReturned = "returned"
)

var ErrCannotVerifyOwnEntry = &Error{Code: "cannot_verify_own_entry", Message: "You cannot verify your own entry."}

type EntryVersion struct {
	ID           string
	EntryID      string
	No           int
	Status       string
	WorkDate     time.Time
	Minutes      int
	Role         string
	Description  string
	EvidenceURL  string
	FileID       string
	File         *File
	SubmittedAt  *time.Time
	VerifiedBy   string
	VerifierName string
	VerifiedAt   *time.Time
	ReturnedBy   string
	ReturnedAt   *time.Time
	ReturnNote   string
	Canonical    string
	ContentHash  string
	SigEd25519   []byte
	SigMLDSA     []byte
	KeyIDEd25519 string
	KeyIDMLDSA   string
	SignedAt     *time.Time
	CreatedAt    time.Time
}

type Entry struct {
	ID          string
	Code        string
	AgreementID string
	StudentID   string
	WeekNo      int
	Status      string
	SubmittedAt *time.Time
	IsPublic    bool
	Week        Week
	Versions    []EntryVersion
}

func (e Entry) Current() EntryVersion { return e.Versions[0] }

type Week struct {
	No    int
	Start time.Time
	End   time.Time
	Due   time.Time
}

func WeekOf(start time.Time, no int) Week {
	ws := start.AddDate(0, 0, 7*(no-1))
	return Week{No: no, Start: ws, End: ws.AddDate(0, 0, 6), Due: FirstFridayOnOrAfter(ws)}
}

func WeekNoFor(start, workDate time.Time) int {
	days := int(workDate.Sub(start).Hours() / 24)
	if days < 0 {
		return 0
	}
	return days/7 + 1
}

func NormalizeEntryVersion(v EntryVersion, active AgreementVersion, today time.Time) (EntryVersion, map[string]string) {
	fields := map[string]string{}
	v.Description = strings.TrimSpace(v.Description)
	v.EvidenceURL = strings.TrimSpace(v.EvidenceURL)
	if v.Minutes < 30 || v.Minutes > 2400 || v.Minutes%30 != 0 {
		fields["minutes"] = "Enter between 0.5 and 40 hours in steps of 0.5."
	}
	if n := utf8.RuneCountInString(v.Description); n < 10 || n > 600 {
		fields["description"] = "Write 10 to 600 characters."
	}
	if !active.HasRole(v.Role) {
		fields["role"] = "Choose one of the roles in your agreement."
	}
	if v.EvidenceURL != "" {
		u, err := url.Parse(v.EvidenceURL)
		if err != nil || u.Scheme != "https" || u.Host == "" || len(v.EvidenceURL) > 500 {
			fields["evidenceUrl"] = "Use an https:// link up to 500 characters."
		}
	}
	switch week := WeekNoFor(active.StartDate, v.WorkDate); {
	case v.WorkDate.IsZero():
		fields["workDate"] = "Choose the date you worked."
	case v.WorkDate.After(today):
		fields["workDate"] = "The date cannot be in the future."
	case week < 1 || week > active.WeekCount() || v.WorkDate.After(active.EndDate):
		fields["workDate"] = "Choose a date inside the agreement period."
	}
	return v, fields
}

func hashText(s string) string {
	sum := sha256.Sum256([]byte(s))
	return hex.EncodeToString(sum[:])
}

func EntryPayload(e Entry, v EntryVersion, a Agreement, agreementVersion int, start time.Time) map[string]any {
	week := WeekOf(start, e.WeekNo)
	p := map[string]any{
		"v": 1, "kind": "entry", "code": e.Code, "version": v.No,
		"agreementCode": a.Code, "agreementVersion": agreementVersion, "studentId": e.StudentID,
		"weekNo": e.WeekNo, "weekStart": week.Start.Format(DateLayout), "weekEnd": week.End.Format(DateLayout),
		"workDate": v.WorkDate.Format(DateLayout), "minutes": v.Minutes, "role": v.Role, "description": v.Description,
		"verifiedBy": v.VerifierName,
	}
	if v.VerifiedAt != nil {
		p["verifiedAt"] = v.VerifiedAt.UTC().Format(time.RFC3339)
	}
	if v.EvidenceURL != "" {
		p["evidenceUrlHash"] = hashText(v.EvidenceURL)
	}
	if v.File != nil {
		p["fileSha256"] = v.File.SHA256
	}
	return p
}

func AgreementStart(a Agreement) time.Time {
	if active, ok := a.Active(); ok {
		return active.StartDate
	}
	return a.Latest().StartDate
}
