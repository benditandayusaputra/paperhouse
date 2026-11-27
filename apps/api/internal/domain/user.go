package domain

import (
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

const (
	ViewStudent = "student"
	ViewOwner   = "owner"

	PortfolioShare = "share"
	PortfolioNever = "never"

	CapStudent = "student"
	CapOwner   = "owner"
	CapAdmin   = "admin"
)

type Capabilities struct {
	Student bool
	Owner   bool
	Admin   bool
}

func (c Capabilities) List() []string {
	var out []string
	if c.Student {
		out = append(out, CapStudent)
	}
	if c.Owner {
		out = append(out, CapOwner)
	}
	if c.Admin {
		out = append(out, CapAdmin)
	}
	return out
}

func (c Capabilities) Has(cap string) bool {
	switch cap {
	case CapStudent:
		return c.Student
	case CapOwner:
		return c.Owner
	case CapAdmin:
		return c.Admin
	}
	return false
}

type Privacy struct {
	PortfolioMode      string
	Discoverable       bool
	EmailNotifications bool
}

type Profile struct {
	Name     string
	Title    string
	Program  string
	Semester int
	Faculty  string
	Bio      string
	Skills   []string
}

type User struct {
	ID                  string
	GoogleSub           string
	Email               string
	EmailDomain         string
	Name                string
	Caps                Capabilities
	LastView            string
	Title               string
	Program             string
	Semester            int
	Faculty             string
	Campus              string
	Bio                 string
	Skills              []string
	Privacy             Privacy
	SigningAckAt        *time.Time
	OnboardedAt         *time.Time
	CreatedAt           time.Time
	UnreadNotifications int
	AvatarFileID        string
}

func (u User) Initials() string {
	var out []rune
	for _, word := range strings.Fields(u.Name) {
		r, _ := utf8.DecodeRuneInString(word)
		if unicode.IsLetter(r) && unicode.IsUpper(r) {
			out = append(out, r)
		}
	}
	switch {
	case len(out) == 0:
		r, _ := utf8.DecodeRuneInString(u.Name)
		return strings.ToUpper(string(r))
	case len(out) > 2:
		return string(out[len(out)-2:])
	}
	return string(out)
}

func (u User) HomePath() string {
	switch {
	case u.OnboardedAt == nil:
		return "/onboarding"
	case u.LastView == ViewOwner && u.Caps.Owner, !u.Caps.Student && u.Caps.Owner:
		return "/owner"
	case u.Caps.Student:
		return "/student"
	case u.Caps.Admin:
		return "/admin/domains"
	}
	return "/onboarding"
}

func (u User) GreetingName() string {
	words := strings.Fields(u.Name)
	if len(words) == 0 {
		return ""
	}
	switch strings.TrimSuffix(strings.ToLower(words[0]), ".") {
	case "dr", "prof":
		if len(words) > 1 {
			return words[0] + " " + words[len(words)-1]
		}
	}
	return words[0]
}

func EmailDomain(email string) string {
	at := strings.LastIndexByte(email, '@')
	if at < 0 {
		return ""
	}
	return strings.ToLower(email[at+1:])
}

func SafeReturnTo(path string) string {
	if !strings.HasPrefix(path, "/") || strings.HasPrefix(path, "//") || strings.ContainsAny(path, "\\\r\n") {
		return ""
	}
	return path
}

func RoleCapabilities(role string) (Capabilities, bool) {
	switch role {
	case "student":
		return Capabilities{Student: true}, true
	case "owner":
		return Capabilities{Owner: true}, true
	case "both":
		return Capabilities{Student: true, Owner: true}, true
	}
	return Capabilities{}, false
}

func NameFromIdentity(name, email string) string {
	name = strings.TrimSpace(name)
	if n := utf8.RuneCountInString(name); n >= 2 {
		return truncate(name, 80)
	}
	local, _, _ := strings.Cut(email, "@")
	return truncate(local, 80)
}

func truncate(s string, max int) string {
	if utf8.RuneCountInString(s) <= max {
		return s
	}
	return string([]rune(s)[:max])
}

func NormalizeProfile(p Profile) (Profile, map[string]string) {
	fields := map[string]string{}
	p.Name = strings.TrimSpace(p.Name)
	p.Title = strings.TrimSpace(p.Title)
	p.Program = strings.TrimSpace(p.Program)
	p.Faculty = strings.TrimSpace(p.Faculty)
	p.Bio = strings.TrimSpace(p.Bio)
	if n := utf8.RuneCountInString(p.Name); n < 2 || n > 80 {
		fields["name"] = "Enter a name between 2 and 80 characters."
	}
	for key, value := range map[string]string{"title": p.Title, "program": p.Program, "faculty": p.Faculty} {
		if utf8.RuneCountInString(value) > 80 {
			fields[key] = "Use 80 characters or fewer."
		}
	}
	if utf8.RuneCountInString(p.Bio) > 280 {
		fields["bio"] = "Use 280 characters or fewer."
	}
	if p.Semester != 0 && (p.Semester < 1 || p.Semester > 14) {
		fields["semester"] = "Choose a semester between 1 and 14."
	}
	p.Skills = uniqueSkills(p.Skills)
	if len(p.Skills) > 12 {
		fields["skills"] = "Add up to 12 skills."
	}
	for _, s := range p.Skills {
		if n := utf8.RuneCountInString(s); n < 2 || n > 40 {
			fields["skills"] = "Each skill needs 2 to 40 characters."
		}
	}
	return p, fields
}

func uniqueSkills(skills []string) []string {
	seen := map[string]bool{}
	out := []string{}
	for _, s := range skills {
		s = strings.Join(strings.Fields(s), " ")
		key := strings.ToLower(s)
		if s == "" || seen[key] {
			continue
		}
		seen[key] = true
		out = append(out, s)
	}
	return out
}

func ValidPortfolioMode(mode string) bool {
	return mode == PortfolioShare || mode == PortfolioNever
}
