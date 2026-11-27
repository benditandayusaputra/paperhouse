package domain

import (
	"fmt"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	SessionDraft  = "draft"
	SessionOpen   = "open"
	SessionClosed = "closed"

	ConsentConsented = "consented"
	ConsentWithdrawn = "withdrawn"

	AuditConsentGiven     = "consent_given"
	AuditConsentWithdrawn = "consent_withdrawn"

	WithdrawDeleteDays = 7
)

type ConsentText struct {
	Version   string
	Why       string
	Record    string
	Retention string
	Rights    string
}

type InformantSession struct {
	ID             string
	NeedID         string
	ProjectID      string
	Slug           string
	Topic          string
	Place          string
	IsOnline       bool
	OnlineLink     string
	StartsAt       time.Time
	EndsAt         time.Time
	Slots          int
	Status         string
	Consent        ConsentText
	RetainUntil    time.Time
	CreatedAt      time.Time
	ConsentedCount int
}

func (s InformantSession) SlotsLeft() int { return max(0, s.Slots-s.ConsentedCount) }

func (s InformantSession) DurationMinutes() int { return int(s.EndsAt.Sub(s.StartsAt).Minutes()) }

func SessionSlug(topic string) string { return slugWith(topic, 6) }

func NormalizeSession(s InformantSession, today time.Time) (InformantSession, map[string]string) {
	fields := map[string]string{}
	trim := func(v *string) { *v = strings.TrimSpace(*v) }
	for _, v := range []*string{&s.Topic, &s.Place, &s.OnlineLink, &s.Consent.Version, &s.Consent.Why, &s.Consent.Record, &s.Consent.Retention, &s.Consent.Rights} {
		trim(v)
	}
	if n := utf8.RuneCountInString(s.Topic); n < 3 || n > 120 {
		fields["topic"] = "Enter a topic between 3 and 120 characters."
	}
	if utf8.RuneCountInString(s.Place) > 200 {
		fields["place"] = "Use 200 characters or fewer."
	}
	if s.IsOnline {
		if !strings.HasPrefix(s.OnlineLink, "https://") || len(s.OnlineLink) > 300 {
			fields["onlineLink"] = "Enter a meeting link that starts with https://."
		}
	} else {
		s.OnlineLink = ""
		if s.Place == "" {
			fields["place"] = "Enter where the session takes place."
		}
	}
	if s.StartsAt.IsZero() || s.EndsAt.IsZero() || !s.StartsAt.Before(s.EndsAt) {
		fields["endsAt"] = "The session must end after it starts."
	}
	if s.Slots < 1 || s.Slots > 50 {
		fields["slots"] = "Choose 1 to 50 slots."
	}
	if s.Consent.Version == "" || utf8.RuneCountInString(s.Consent.Version) > 20 {
		fields["consent.version"] = "Enter a version such as v1.2."
	}
	for key, value := range map[string]string{"consent.why": s.Consent.Why, "consent.whatWeRecord": s.Consent.Record, "consent.retention": s.Consent.Retention, "consent.rights": s.Consent.Rights} {
		if value == "" || utf8.RuneCountInString(value) > 1000 {
			fields[key] = "Write 1 to 1,000 characters."
		}
	}
	if s.RetainUntil.IsZero() || s.RetainUntil.Before(today) {
		fields["consent.retainUntil"] = "Choose today or a later date."
	}
	if s.Status == "" {
		s.Status = SessionDraft
	}
	if s.Status != SessionDraft && s.Status != SessionOpen && s.Status != SessionClosed {
		fields["status"] = "Choose draft, open or closed."
	}
	return s, fields
}

type Consent struct {
	ID             string
	SessionID      string
	ProjectID      string
	Code           string
	ConsentVersion string
	AgreedAt       time.Time
	WithdrawnAt    *time.Time
	DeleteBy       *time.Time
	TokenHash      []byte
	Session        InformantSession
	OwnerName      string
	OwnerEmail     string
}

func (c Consent) Status() string {
	if c.WithdrawnAt != nil {
		return ConsentWithdrawn
	}
	return ConsentConsented
}

func ConsentCode(n int) string { return fmt.Sprintf("INF-%02d", n) }
