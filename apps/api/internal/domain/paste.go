package domain

import (
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode/utf8"
)

var (
	emailPattern       = regexp.MustCompile(`(?i)[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}`)
	phonePattern       = regexp.MustCompile(`(\+62|62|0)[ -]?8[0-9\- ]{7,13}`)
	urlPattern         = regexp.MustCompile(`(?i)\b(https?://|www\.)\S+`)
	contactLinePattern = regexp.MustCompile(`(?im)^\s*(hubungi|contact|cp|wa)\b.*$`)
)

const couldNotRead = "Could not read this field"

func RedactMessage(message string) string {
	out := contactLinePattern.ReplaceAllString(message, "")
	out = emailPattern.ReplaceAllString(out, "[email removed]")
	out = urlPattern.ReplaceAllString(out, "[link removed]")
	out = phonePattern.ReplaceAllString(out, "[phone removed]")
	lines := strings.Split(out, "\n")
	kept := lines[:0]
	for _, l := range lines {
		if strings.TrimSpace(l) != "" {
			kept = append(kept, strings.TrimRight(l, " "))
		}
	}
	return strings.Join(kept, "\n")
}

func ValidPasteMessage(message string) bool {
	n := utf8.RuneCountInString(strings.TrimSpace(message))
	return n >= 1 && n <= 2000
}

type ModelField[T any] struct {
	Value         *T     `json:"value"`
	SourcePhrase  string `json:"sourcePhrase"`
	MissingReason string `json:"missingReason"`
}

type ModelDraft struct {
	Type              ModelField[string]   `json:"type"`
	Title             ModelField[string]   `json:"title"`
	CreditRoles       ModelField[[]string] `json:"creditRoles"`
	Skills            ModelField[[]string] `json:"skills"`
	HoursPerWeek      ModelField[int]      `json:"hoursPerWeek"`
	DurationWeeks     ModelField[int]      `json:"durationWeeks"`
	Slots             ModelField[int]      `json:"slots"`
	ApplyBy           ModelField[string]   `json:"applyBy"`
	StartDate         ModelField[string]   `json:"startDate"`
	InformantTarget   ModelField[int]      `json:"informantTarget"`
	SessionMinutes    ModelField[int]      `json:"sessionMinutes"`
	InformantMode     ModelField[string]   `json:"informantMode"`
	ResourceItem      ModelField[string]   `json:"resourceItem"`
	ResourceQtyNeeded ModelField[int]      `json:"resourceQtyNeeded"`
}

type DraftField struct {
	Value         any
	SourcePhrase  string
	MissingReason string
}

func field[T any](f ModelField[T], valid func(T) (any, bool)) DraftField {
	out := DraftField{SourcePhrase: strings.TrimSpace(f.SourcePhrase), MissingReason: strings.TrimSpace(f.MissingReason)}
	if f.Value == nil {
		if out.MissingReason == "" {
			out.MissingReason = "The message does not say"
		}
		return out
	}
	v, ok := valid(*f.Value)
	if !ok {
		return DraftField{SourcePhrase: out.SourcePhrase, MissingReason: couldNotRead}
	}
	out.Value, out.MissingReason = v, ""
	return out
}

func intIn(lo, hi int) func(int) (any, bool) {
	return func(v int) (any, bool) { return v, v >= lo && v <= hi }
}

func oneOf(options ...string) func(string) (any, bool) {
	return func(v string) (any, bool) {
		v = strings.ToLower(strings.TrimSpace(v))
		return v, slices.Contains(options, v)
	}
}

func textUpTo(n int) func(string) (any, bool) {
	return func(v string) (any, bool) {
		v = strings.Join(strings.Fields(v), " ")
		return v, v != "" && utf8.RuneCountInString(v) <= n
	}
}

var monthDay = regexp.MustCompile(`^(\d{4}-)?(\d{2})-(\d{2})$`)

func dateIn(today time.Time) func(string) (any, bool) {
	return func(v string) (any, bool) {
		m := monthDay.FindStringSubmatch(strings.TrimSpace(v))
		if m == nil {
			return nil, false
		}
		year := today.Format("2006")
		t, err := time.Parse(DateLayout, year+"-"+m[2]+"-"+m[3])
		if err != nil {
			return nil, false
		}
		if t.Before(today) {
			t = t.AddDate(1, 0, 0)
		}
		return t.Format(DateLayout), true
	}
}

func NormalizeDraft(d ModelDraft, today time.Time) map[string]DraftField {
	roles := func(v []string) (any, bool) {
		out := []string{}
		for _, r := range v {
			r = strings.ToLower(strings.TrimSpace(r))
			if CreditRoleIndex(r) >= 0 && !slices.Contains(out, r) {
				out = append(out, r)
			}
		}
		return out, len(out) > 0
	}
	skills := func(v []string) (any, bool) {
		out := []string{}
		for _, s := range v {
			s = strings.Join(strings.Fields(s), " ")
			if n := utf8.RuneCountInString(s); n >= 2 && n <= 40 && len(out) < 12 {
				out = append(out, s)
			}
		}
		return out, len(out) > 0
	}
	return map[string]DraftField{
		"type":              field(d.Type, oneOf(NeedAssistant, NeedInformant, NeedFunds, NeedResources)),
		"title":             field(d.Title, textUpTo(100)),
		"creditRoles":       field(d.CreditRoles, roles),
		"skills":            field(d.Skills, skills),
		"hoursPerWeek":      field(d.HoursPerWeek, intIn(1, 40)),
		"durationWeeks":     field(d.DurationWeeks, intIn(1, 52)),
		"slots":             field(d.Slots, intIn(1, 20)),
		"applyBy":           field(d.ApplyBy, dateIn(today)),
		"startDate":         field(d.StartDate, dateIn(today)),
		"informantTarget":   field(d.InformantTarget, intIn(1, 500)),
		"sessionMinutes":    field(d.SessionMinutes, intIn(5, 240)),
		"informantMode":     field(d.InformantMode, oneOf("online", "onsite", "both")),
		"resourceItem":      field(d.ResourceItem, textUpTo(100)),
		"resourceQtyNeeded": field(d.ResourceQtyNeeded, intIn(1, 999)),
	}
}

type PasteDraft struct {
	ID        string
	ProjectID string
	Model     string
	Redacted  string
	Fields    map[string]DraftField
}
