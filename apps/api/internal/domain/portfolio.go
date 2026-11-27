package domain

import (
	"cmp"
	"encoding/json"
	"fmt"
	"slices"
	"strconv"
	"time"
)

const (
	VerifyValid            = "valid"
	VerifyChanged          = "changed"
	VerifyRevoked          = "revoked"
	VerifyInvalidSignature = "invalid_signature"

	LinkActive  = "active"
	LinkRevoked = "revoked"
)

var (
	ErrPortfolioEmpty      = &Error{Code: "portfolio_empty", Message: "Choose at least one verified entry to make public."}
	ErrPortfolioUnverified = &Error{Code: "portfolio_has_unverified_entries", Message: "Every public entry must be verified before you sign."}
	ErrPortfolioModeNever  = &Error{Code: "portfolio_mode_never", Message: "Your privacy setting says never public. Change it in your profile first."}
)

type PortfolioLink struct {
	ID          string
	PortfolioID string
	StudentID   string
	Slug        string
	Status      string
	CreatedAt   time.Time
	RevokedAt   *time.Time
}

type Snapshot struct {
	ID           string
	LinkID       string
	Canonical    string
	ContentHash  string
	SigEd25519   []byte
	SigMLDSA     []byte
	KeyIDEd25519 string
	KeyIDMLDSA   string
	EntryCount   int
	TotalMinutes int
	SignedAt     time.Time
}

type PayloadStudent struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Program  string `json:"program,omitempty"`
	Semester int    `json:"semester,omitempty"`
	Faculty  string `json:"faculty,omitempty"`
	Campus   string `json:"campus,omitempty"`
}

type PayloadOwner struct {
	Name  string `json:"name"`
	Title string `json:"title,omitempty"`
}

type PayloadRole struct {
	Role   string `json:"role"`
	Degree string `json:"degree"`
}

type PayloadAgreement struct {
	Code         string        `json:"code"`
	Version      int           `json:"version"`
	HoursPerWeek int           `json:"hoursPerWeek"`
	Roles        []PayloadRole `json:"roles"`
	Recognition  string        `json:"recognition,omitempty"`
}

type PayloadEntry struct {
	Code        string `json:"code"`
	Version     int    `json:"version"`
	WeekNo      int    `json:"weekNo"`
	WeekStart   string `json:"weekStart"`
	WeekEnd     string `json:"weekEnd"`
	Minutes     int    `json:"minutes"`
	Role        string `json:"role"`
	Description string `json:"description"`
	VerifiedBy  string `json:"verifiedBy,omitempty"`
	VerifiedAt  string `json:"verifiedAt,omitempty"`
}

type PayloadProject struct {
	ID        string           `json:"id"`
	Title     string           `json:"title"`
	StartDate string           `json:"startDate"`
	EndDate   string           `json:"endDate"`
	Owner     PayloadOwner     `json:"owner"`
	Agreement PayloadAgreement `json:"agreement"`
	Entries   []PayloadEntry   `json:"entries"`
}

type PayloadTotals struct {
	Projects int `json:"projects"`
	Minutes  int `json:"minutes"`
	Roles    int `json:"roles"`
	Entries  int `json:"entries"`
}

type PortfolioPayload struct {
	V        int              `json:"v"`
	Kind     string           `json:"kind"`
	Slug     string           `json:"slug"`
	SignedAt string           `json:"signedAt"`
	Student  PayloadStudent   `json:"student"`
	Projects []PayloadProject `json:"projects"`
	Totals   PayloadTotals    `json:"totals"`
}

type PortfolioItem struct {
	Entry     Entry
	Agreement Agreement
}

func BuildPortfolioPayload(student User, items []PortfolioItem, slug string, signedAt time.Time) PortfolioPayload {
	byAgreement := map[string]*PayloadProject{}
	starts := map[string]time.Time{}
	roles := map[string]bool{}
	totals := PayloadTotals{}
	for _, item := range items {
		a := item.Agreement
		active, ok := a.Active()
		if !ok {
			active = a.Latest()
		}
		p, ok := byAgreement[a.ID]
		if !ok {
			var payloadRoles []PayloadRole
			for _, r := range active.Roles {
				payloadRoles = append(payloadRoles, PayloadRole(r))
				roles[r.Role] = true
			}
			p = &PayloadProject{
				ID: a.ProjectID, Title: a.Project.Title,
				StartDate: active.StartDate.Format(DateLayout), EndDate: active.EndDate.Format(DateLayout),
				Owner: PayloadOwner{Name: a.Owner.Name, Title: a.Owner.Title},
				Agreement: PayloadAgreement{
					Code: a.Code, Version: active.No, HoursPerWeek: active.HoursPerWeek,
					Roles: payloadRoles, Recognition: active.Recognition.Text(),
				},
			}
			byAgreement[a.ID] = p
			starts[a.ID] = active.StartDate
		}
		v := item.Entry.Current()
		week := WeekOf(starts[a.ID], item.Entry.WeekNo)
		entry := PayloadEntry{
			Code: item.Entry.Code, Version: v.No, WeekNo: item.Entry.WeekNo,
			WeekStart: week.Start.Format(DateLayout), WeekEnd: week.End.Format(DateLayout),
			Minutes: v.Minutes, Role: v.Role, Description: v.Description, VerifiedBy: v.VerifierName,
		}
		if v.VerifiedAt != nil {
			entry.VerifiedAt = v.VerifiedAt.UTC().Format(time.RFC3339)
		}
		p.Entries = append(p.Entries, entry)
		totals.Entries++
		totals.Minutes += v.Minutes
	}
	projects := make([]PayloadProject, 0, len(byAgreement))
	for _, p := range byAgreement {
		slices.SortFunc(p.Entries, func(a, b PayloadEntry) int { return a.WeekNo - b.WeekNo })
		projects = append(projects, *p)
	}
	slices.SortFunc(projects, func(a, b PayloadProject) int {
		return cmp.Or(cmp.Compare(a.StartDate, b.StartDate), cmp.Compare(a.ID, b.ID))
	})
	totals.Projects = len(projects)
	totals.Roles = len(roles)
	return PortfolioPayload{
		V: 1, Kind: "portfolio", Slug: slug, SignedAt: signedAt.UTC().Format(time.RFC3339),
		Student: PayloadStudent{
			ID: student.ID, Name: student.Name, Program: student.Program, Semester: student.Semester,
			Faculty: student.Faculty, Campus: student.Campus,
		},
		Projects: projects, Totals: totals,
	}
}

type VerifyDiff struct {
	Path    string
	Context string
	Label   string
	Before  string
	After   string
}

var diffLabels = map[string]string{
	"minutes": "Hours", "description": "Description", "role": "Role", "weekStart": "Week start", "weekEnd": "Week end",
	"title": "Project", "startDate": "Start date", "endDate": "End date", "hoursPerWeek": "Weekly hours",
	"recognition": "Recognition", "name": "Name", "program": "Program", "semester": "Semester", "faculty": "Faculty",
	"campus": "Campus", "degree": "Degree", "code": "Record",
}

var diffSkip = map[string]bool{"v": true, "kind": true, "slug": true, "signedAt": true, "totals": true, "version": true,
	"verifiedAt": true, "verifiedBy": true, "id": true}

func diffValue(key string, v any) string {
	switch t := v.(type) {
	case nil:
		return "None"
	case float64:
		switch key {
		case "minutes":
			h := t / 60
			if h == float64(int(h)) {
				return fmt.Sprintf("%d h", int(h))
			}
			return strconv.FormatFloat(h, 'f', 1, 64) + " h"
		case "hoursPerWeek":
			return fmt.Sprintf("%d h/week", int(t))
		}
		return strconv.FormatFloat(t, 'f', -1, 64)
	case string:
		if i := CreditRoleIndex(t); key == "role" && i >= 0 {
			return CreditRoles[i].Label
		}
		if d, err := time.Parse(DateLayout, t); err == nil {
			return HumanDate(d)
		}
		return t
	case map[string]any, []any:
		return "Record"
	}
	return fmt.Sprint(v)
}

func shortRange(start, end string) string {
	a, errA := time.Parse(DateLayout, start)
	b, errB := time.Parse(DateLayout, end)
	if errA != nil || errB != nil {
		return ""
	}
	if a.Month() == b.Month() && a.Year() == b.Year() {
		return fmt.Sprintf("%d to %d %s", a.Day(), b.Day(), b.Format("Jan"))
	}
	return fmt.Sprintf("%d %s to %d %s", a.Day(), a.Format("Jan"), b.Day(), b.Format("Jan"))
}

func entryContext(project string, entry map[string]any) string {
	return fmt.Sprintf("%s · Week %v · %s", project, entry["weekNo"], shortRange(fmt.Sprint(entry["weekStart"]), fmt.Sprint(entry["weekEnd"])))
}

func identity(item any) (string, bool) {
	m, ok := item.(map[string]any)
	if !ok {
		return "", false
	}
	for _, key := range []string{"code", "id", "role"} {
		if v, ok := m[key].(string); ok {
			return key + ":" + v, true
		}
	}
	return "", false
}

func PortfolioDiff(signed, current string) []VerifyDiff {
	var before, after any
	if json.Unmarshal([]byte(signed), &before) != nil || json.Unmarshal([]byte(current), &after) != nil {
		return nil
	}
	var out []VerifyDiff
	var walk func(path, key, project, context string, b, a any)
	itemContext := func(project string, item any) string {
		if m, ok := item.(map[string]any); ok && m["weekNo"] != nil {
			return entryContext(project, m)
		}
		if m, ok := item.(map[string]any); ok {
			if t, ok := m["title"].(string); ok {
				return t
			}
		}
		return project
	}
	walk = func(path, key, project, context string, b, a any) {
		if diffSkip[key] {
			return
		}
		bm, bIsMap := b.(map[string]any)
		am, aIsMap := a.(map[string]any)
		if bIsMap && aIsMap {
			if t, ok := bm["title"].(string); ok && bm["agreement"] != nil {
				project, context = t, t
			}
			if bm["weekNo"] != nil {
				context = entryContext(project, bm)
			}
			keys := map[string]bool{}
			for k := range bm {
				keys[k] = true
			}
			for k := range am {
				keys[k] = true
			}
			sorted := make([]string, 0, len(keys))
			for k := range keys {
				sorted = append(sorted, k)
			}
			slices.Sort(sorted)
			for _, k := range sorted {
				child := k
				if path != "" {
					child = path + "." + k
				}
				walk(child, k, project, context, bm[k], am[k])
			}
			return
		}
		bl, bIsList := b.([]any)
		al, aIsList := a.([]any)
		if bIsList && aIsList {
			afterByID := map[string]int{}
			for i, item := range al {
				if id, ok := identity(item); ok {
					afterByID[id] = i
				}
			}
			matched := map[int]bool{}
			for i, item := range bl {
				id, keyed := identity(item)
				j, found := afterByID[id]
				if !keyed {
					j, found = i, i < len(al)
				}
				if !found {
					out = append(out, VerifyDiff{Path: fmt.Sprintf("%s[%d]", path, i), Context: itemContext(project, item),
						Label: "Record removed", Before: "Shown", After: "Removed"})
					continue
				}
				matched[j] = true
				walk(fmt.Sprintf("%s[%d]", path, i), "", project, context, item, al[j])
			}
			for j, item := range al {
				if !matched[j] {
					out = append(out, VerifyDiff{Path: fmt.Sprintf("%s[%d]", path, j), Context: itemContext(project, item),
						Label: "Record added", Before: "Not shown", After: "Added"})
				}
			}
			return
		}
		if fmt.Sprint(b) == fmt.Sprint(a) {
			return
		}
		label := diffLabels[key]
		if label == "" {
			label = key
		}
		out = append(out, VerifyDiff{Path: path, Context: context, Label: label, Before: diffValue(key, b), After: diffValue(key, a)})
	}
	walk("", "", "", "", before, after)
	return out
}
