//go:build integration

package http

import (
	"strings"
	"testing"
)

const (
	nadiaID = "019a0000-0000-7000-8000-000000000001"
	rinaID  = "019a0000-0000-7000-8000-000000000002"
	fajarID = "019a0000-0000-7000-8000-000000000004"
	yusufID = "019a0000-0000-7000-8000-000000000003"
)

func (h *harness) signedIn(persona string) *browser {
	h.t.Helper()
	switch persona {
	case "student":
		h.seedPersona(nadiaID, "nadia.putri@student.demo.ac.id", "Nadia Putri", true, false)
	case "owner":
		h.seedPersona(rinaID, "rina.kartika@demo.ac.id", "Dr. Rina Kartika", false, true)
	case "both":
		h.seedPersona(fajarID, "fajar.pratama@student.demo.ac.id", "Fajar Pratama", true, true)
	case "admin":
		h.seedPersona(yusufID, "yusuf.hakim@demo.ac.id", "Yusuf Hakim", false, false)
		h.exec(`UPDATE users SET is_admin = true WHERE id = $1`, yusufID)
	}
	b := h.browser()
	b.primeCSRF()
	if res := b.do("POST", "/api/v1/auth/demo", map[string]any{"persona": persona}); res.status != 200 {
		h.t.Fatalf("demo sign-in %s: %d %v", persona, res.status, res.body)
	}
	return b
}

func data(r response) map[string]any {
	d, _ := r.body["data"].(map[string]any)
	return d
}

func fieldErrors(r response) map[string]any {
	e, _ := r.body["error"].(map[string]any)
	f, _ := e["fields"].(map[string]any)
	return f
}

func assistantNeed() map[string]any {
	return map[string]any{
		"type": "assistant", "title": "Research assistant, survey fieldwork",
		"creditRoles":  []string{"investigation", "data_curation", "visualization"},
		"skills":       []string{"Python", "Survey design"},
		"hoursPerWeek": 6, "durationWeeks": 8, "slots": 2, "workMode": "both", "applyBy": "2026-12-10",
		"recognition": map[string]any{"acknowledgement": true, "coauthorCondition": "if the data chapter is published", "certificate": false},
	}
}

func createProject(t *testing.T, b *browser) string {
	t.Helper()
	res := b.do("POST", "/api/v1/owner/projects", map[string]any{
		"title": "Mapping student commuting patterns in Greater Jakarta", "abstract": "Where and how students travel.",
		"faculty": "Faculty of Computing", "program": "Information Systems", "startDate": "2026-12-01", "endDate": "2027-01-26",
	})
	if res.status != 201 {
		t.Fatalf("create project: %d %v", res.status, res.body)
	}
	return data(res)["id"].(string)
}

func TestProjects_F2_4_PublishWithoutNeedsIsRejected(t *testing.T) {
	h := newHarness(t)
	owner := h.signedIn("owner")
	id := createProject(t, owner)
	res := owner.do("POST", "/api/v1/owner/projects/"+id+"/publish", nil)
	if res.status != 422 || errorCode(res) != "project_has_no_needs" {
		t.Fatalf("publish without needs: %d %v", res.status, res.body)
	}
}

func TestProjects_F2_2_EachNeedTypeRequiresItsFields(t *testing.T) {
	h := newHarness(t)
	owner := h.signedIn("owner")
	id := createProject(t, owner)
	required := map[string][]string{
		"assistant": {"creditRoles", "skills", "hoursPerWeek", "durationWeeks", "slots", "workMode", "applyBy"},
		"informant": {"informantTarget", "sessionMinutes", "informantMode"},
		"funds":     {"fundsTarget"},
		"resources": {"resourceItem", "resourceQtyNeeded"},
	}
	for typ, keys := range required {
		res := owner.do("POST", "/api/v1/owner/projects/"+id+"/needs", map[string]any{"type": typ, "title": "A need title"})
		fields := fieldErrors(res)
		if res.status != 422 {
			t.Fatalf("%s without fields: %d", typ, res.status)
		}
		for _, key := range keys {
			if fields[key] == nil {
				t.Errorf("%s: no error for %s (%v)", typ, key, fields)
			}
		}
	}
	valid := []map[string]any{
		assistantNeed(),
		{"type": "informant", "title": "Commuting students", "description": "Students who commute daily", "informantTarget": 20, "sessionMinutes": 30, "informantMode": "both"},
		{"type": "funds", "title": "Transport vouchers", "fundsTarget": 4500000},
		{"type": "resources", "title": "GPS loggers", "resourceItem": "GPS logger", "resourceQtyNeeded": 2},
	}
	for _, need := range valid {
		res := owner.do("POST", "/api/v1/owner/projects/"+id+"/needs", need)
		if res.status != 201 || data(res)["status"] != "draft" {
			t.Fatalf("%s: %d %v", need["type"], res.status, res.body)
		}
	}
	if res := owner.do("POST", "/api/v1/owner/projects/"+id+"/needs", map[string]any{"type": "volunteer", "title": "Helpers"}); fieldErrors(res)["type"] == nil {
		t.Fatalf("unknown type: %v", res.body)
	}
}

func TestProjects_F2_2_ApplyByMustFallWithinProjectPeriod(t *testing.T) {
	h := newHarness(t)
	owner := h.signedIn("owner")
	id := createProject(t, owner)
	for _, day := range []string{"2026-11-30", "2027-01-27"} {
		need := assistantNeed()
		need["applyBy"] = day
		res := owner.do("POST", "/api/v1/owner/projects/"+id+"/needs", need)
		if res.status != 422 || fieldErrors(res)["applyBy"] == nil {
			t.Fatalf("apply-by %s outside the project: %d %v", day, res.status, res.body)
		}
	}
	created := data(owner.do("POST", "/api/v1/owner/projects/"+id+"/needs", assistantNeed()))
	moved := assistantNeed()
	moved["applyBy"] = "2027-02-15"
	res := owner.do("PATCH", "/api/v1/owner/needs/"+created["id"].(string), moved)
	if res.status != 422 || fieldErrors(res)["applyBy"] == nil {
		t.Fatalf("edit moved apply-by past the end date: %d %v", res.status, res.body)
	}
}

func TestProjects_F2_AC1_PublishedNeedAppearsOnPublicPage(t *testing.T) {
	h := newHarness(t)
	owner := h.signedIn("owner")
	id := createProject(t, owner)
	project := data(owner.do("GET", "/api/v1/owner/projects/"+id, nil))
	slug := project["slug"].(string)
	if anon := h.browser().do("GET", "/api/v1/public/projects/"+slug, nil); anon.status != 404 {
		t.Fatalf("draft project is public: %d", anon.status)
	}
	owner.do("POST", "/api/v1/owner/projects/"+id+"/needs", assistantNeed())
	owner.do("POST", "/api/v1/owner/projects/"+id+"/needs", map[string]any{"type": "resources", "title": "GPS loggers", "resourceItem": "GPS logger", "resourceQtyNeeded": 2})
	published := owner.do("POST", "/api/v1/owner/projects/"+id+"/publish", nil)
	if published.status != 200 || data(published)["status"] != "open" || data(published)["publishedAt"] == nil {
		t.Fatalf("publish: %d %v", published.status, published.body)
	}

	pub := h.browser().do("GET", "/api/v1/public/projects/"+slug, nil)
	d := data(pub)
	needs := d["needs"].([]any)
	first := needs[0].(map[string]any)
	summary := d["summary"].(map[string]any)
	if pub.status != 200 || len(needs) != 2 || first["status"] != "open" || first["title"] != "Research assistant, survey fieldwork" {
		t.Fatalf("public page: %d %v", pub.status, pub.body)
	}
	if first["recognition"].(map[string]any)["text"] != "Named in acknowledgements, co-author if the data chapter is published." {
		t.Fatalf("recognition: %v", first["recognition"])
	}
	if summary["assistantSlots"] != float64(2) || summary["resourcesNeeded"] != float64(2) || summary["resourcesOffered"] != float64(0) {
		t.Fatalf("summary: %v", summary)
	}
	owner_ := d["owner"].(map[string]any)
	if owner_["initials"] != "RK" || owner_["name"] != "Dr. Rina Kartika" {
		t.Fatalf("owner: %v", owner_)
	}
	if roles := first["creditRoles"].([]any); roles[0] != "data_curation" || roles[1] != "investigation" {
		t.Fatalf("roles not in CRediT order: %v", roles)
	}

	added := owner.do("POST", "/api/v1/owner/projects/"+id+"/needs", map[string]any{"type": "funds", "title": "Transport vouchers", "fundsTarget": 4500000})
	if data(added)["status"] != "open" {
		t.Fatalf("need added after publishing should be open: %v", added.body)
	}
	if n := h.count(`SELECT count(*) FROM audit_events WHERE action = 'edited'`); n != 0 {
		t.Fatalf("no edit yet, got %d audit events", n)
	}
	edit := assistantNeed()
	edit["hoursPerWeek"] = 8
	needID := first["id"].(string)
	if res := owner.do("PATCH", "/api/v1/owner/needs/"+needID, edit); res.status != 200 || data(res)["hoursPerWeek"] != float64(8) {
		t.Fatalf("edit need: %d %v", res.status, res.body)
	}
	if n := h.count(`SELECT count(*) FROM audit_events WHERE action = 'edited' AND subject_id = $1`, needID); n != 1 {
		t.Fatalf("editing a published need must be audited, got %d", n)
	}
	edit["type"] = "funds"
	if res := owner.do("PATCH", "/api/v1/owner/needs/"+needID, edit); fieldErrors(res)["type"] == nil {
		t.Fatalf("type change accepted: %v", res.body)
	}

	dash := data(owner.do("GET", "/api/v1/owner/dashboard", nil))
	counters := dash["counters"].(map[string]any)
	if dash["greetingName"] != "Dr. Kartika" || counters["openNeeds"] != float64(3) || counters["openNeedsProjects"] != float64(1) {
		t.Fatalf("dashboard: %v", dash)
	}
	list := owner.do("GET", "/api/v1/owner/projects?status=open", nil)
	if items := list.body["data"].([]any); len(items) != 1 || items[0].(map[string]any)["needCount"] != float64(3) {
		t.Fatalf("list: %v", list.body)
	}
	if meta := list.body["meta"].(map[string]any); meta["total"] != float64(1) || meta["pageSize"] != float64(20) {
		t.Fatalf("meta: %v", meta)
	}
}

func TestProjects_StatusTransitionsAndDeletion(t *testing.T) {
	h := newHarness(t)
	owner := h.signedIn("owner")
	draft := createProject(t, owner)
	if res := owner.do("POST", "/api/v1/owner/projects/"+draft+"/status", map[string]any{"status": "ongoing"}); res.status != 409 {
		t.Fatalf("draft to ongoing: %d", res.status)
	}
	if res := owner.do("DELETE", "/api/v1/owner/projects/"+draft, nil); res.status != 204 {
		t.Fatalf("delete draft: %d", res.status)
	}

	id := createProject(t, owner)
	need := data(owner.do("POST", "/api/v1/owner/projects/"+id+"/needs", assistantNeed()))
	owner.do("POST", "/api/v1/owner/projects/"+id+"/publish", nil)
	if res := owner.do("DELETE", "/api/v1/owner/needs/"+need["id"].(string), nil); res.status != 409 {
		t.Fatalf("deleting the only need of an open project: %d", res.status)
	}
	if res := owner.do("DELETE", "/api/v1/owner/projects/"+id, nil); res.status != 409 {
		t.Fatalf("delete published: %d", res.status)
	}
	ongoing := owner.do("POST", "/api/v1/owner/projects/"+id+"/status", map[string]any{"status": "ongoing"})
	if ongoing.status != 200 || data(ongoing)["status"] != "ongoing" || data(ongoing)["needs"].([]any)[0].(map[string]any)["status"] != "closed" {
		t.Fatalf("stop recruiting: %d %v", ongoing.status, ongoing.body)
	}
	if res := owner.do("POST", "/api/v1/owner/projects/"+id+"/status", map[string]any{"status": "open"}); res.status != 409 {
		t.Fatalf("reopen: %d", res.status)
	}
	if res := owner.do("POST", "/api/v1/owner/projects/"+id+"/status", map[string]any{"status": "closed"}); res.status != 200 {
		t.Fatalf("close: %d", res.status)
	}
}

func TestProjects_F1_AC3_StudentCannotCallOwnerEndpoints(t *testing.T) {
	h := newHarness(t)
	student := h.signedIn("student")
	for _, path := range []string{"/api/v1/owner/dashboard", "/api/v1/owner/projects"} {
		if res := student.do("GET", path, nil); res.status != 403 {
			t.Errorf("%s: %d", path, res.status)
		}
	}
	if res := student.do("POST", "/api/v1/owner/projects", map[string]any{"title": "Sneaky project"}); res.status != 403 {
		t.Errorf("create: %d", res.status)
	}
}

func TestProjects_OtherOwnersProjectIsNotFound(t *testing.T) {
	h := newHarness(t)
	rina := h.signedIn("owner")
	id := createProject(t, rina)
	fajar := h.signedIn("both")
	for _, method := range []string{"GET", "PATCH", "DELETE"} {
		if res := fajar.do(method, "/api/v1/owner/projects/"+id, map[string]any{"title": "Taken over project"}); res.status != 404 {
			t.Errorf("%s other owner's project: %d", method, res.status)
		}
	}
	if res := fajar.do("GET", "/api/v1/owner/projects/not-a-uuid", nil); res.status != 404 {
		t.Errorf("malformed id: %d", res.status)
	}
}

func TestReference_CreditRolesAndSkills(t *testing.T) {
	h := newHarness(t)
	roles := h.browser().do("GET", "/api/v1/reference/credit-roles", nil)
	list := roles.body["data"].([]any)
	if len(list) != 14 || list[12].(map[string]any)["label"] != "Writing: original draft" {
		t.Fatalf("credit roles: %v", roles.body)
	}
	owner := h.signedIn("owner")
	id := createProject(t, owner)
	owner.do("POST", "/api/v1/owner/projects/"+id+"/needs", assistantNeed())
	skills := owner.do("GET", "/api/v1/reference/skills?q=py", nil)
	if got := skills.body["data"].([]any); len(got) != 1 || got[0] != "Python" {
		t.Fatalf("skills: %v", skills.body)
	}
	if res := owner.do("GET", "/api/v1/reference/skills?q=%25", nil); len(res.body["data"].([]any)) != 0 {
		t.Fatalf("LIKE wildcard not escaped: %v", res.body)
	}
}

func TestProjects_CoverPhotoIsPrivateWhileDraftAndPublicOnceOpen(t *testing.T) {
	h := newHarness(t)
	owner := h.signedIn("owner")
	student := h.signedIn("student")
	other := h.signedIn("both")
	id := createProject(t, owner)
	owner.do("POST", "/api/v1/owner/projects/"+id+"/needs", assistantNeed())
	cover := data(owner.upload("cover", "lab.png", pngBytes()))["id"].(string)

	if res := other.do("PUT", "/api/v1/owner/projects/"+id+"/cover", map[string]any{"fileId": cover}); res.status != 404 {
		t.Fatalf("other owner sets cover: %d", res.status)
	}
	set := owner.do("PUT", "/api/v1/owner/projects/"+id+"/cover", map[string]any{"fileId": cover})
	if set.status != 200 || data(set)["coverUrl"] != "/api/v1/files/"+cover {
		t.Fatalf("set cover on draft: %d %v", set.status, set.body)
	}
	if status, _ := student.raw("/api/v1/files/" + cover); status != 404 {
		t.Fatalf("student reads a draft cover: %d", status)
	}

	slug := data(owner.do("POST", "/api/v1/owner/projects/"+id+"/publish", nil))["slug"].(string)
	public := data(h.browser().do("GET", "/api/v1/public/projects/"+slug, nil))
	if public["coverUrl"] != "/api/v1/public/projects/"+slug+"/cover?v="+cover[:8] {
		t.Fatalf("public cover url: %v", public["coverUrl"])
	}
	if detail := data(student.do("GET", "/api/v1/student/projects/"+slug, nil)); detail["coverUrl"] != public["coverUrl"] {
		t.Fatalf("student project cover url: %v", detail["coverUrl"])
	}
	status, header := h.browser().raw("/api/v1/public/projects/" + slug + "/cover")
	if status != 200 || header.Get("Content-Type") != "image/png" || !strings.Contains(header.Get("Cache-Control"), "public") {
		t.Fatalf("public cover: %d %v", status, header)
	}
	if res := other.do("PUT", "/api/v1/owner/projects/"+id+"/cover", map[string]any{"fileId": cover}); res.status != 404 {
		t.Fatalf("other owner after publish: %d", res.status)
	}
	otherFile := data(other.upload("cover", "x.png", pngBytes()))["id"].(string)
	if res := owner.do("PUT", "/api/v1/owner/projects/"+id+"/cover", map[string]any{"fileId": otherFile}); res.status != 422 {
		t.Fatalf("someone else's file as cover: %d %v", res.status, res.body)
	}
	if res := owner.do("DELETE", "/api/v1/owner/projects/"+id+"/cover", nil); res.status != 200 || data(res)["coverUrl"] != nil {
		t.Fatalf("remove cover: %d %v", res.status, res.body)
	}
	if status, _ := h.browser().raw("/api/v1/public/projects/" + slug + "/cover"); status != 404 {
		t.Fatalf("removed cover still public: %d", status)
	}
}
