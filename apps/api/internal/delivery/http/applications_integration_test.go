//go:build integration

package http

import (
	"bytes"
	"io"
	"mime/multipart"
	nethttp "net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gofiber/fiber/v3"
)

const (
	bimaID = "019a0000-0000-7000-8000-000000000005"
)

func (b *browser) upload(purpose, name string, content []byte) response {
	b.h.t.Helper()
	var body bytes.Buffer
	w := multipart.NewWriter(&body)
	_ = w.WriteField("purpose", purpose)
	part, _ := w.CreateFormFile("file", name)
	_, _ = part.Write(content)
	_ = w.Close()
	req := httptest.NewRequest("POST", "/api/v1/files", &body)
	req.Header.Set("Content-Type", w.FormDataContentType())
	req.Header.Set("X-CSRF-Token", b.cookies["ph_csrf"])
	for name, value := range b.cookies {
		req.AddCookie(&nethttp.Cookie{Name: name, Value: value})
	}
	resp, err := b.h.app.Test(req, fiber.TestConfig{Timeout: 10 * time.Second})
	if err != nil {
		b.h.t.Fatal(err)
	}
	out := response{status: resp.StatusCode}
	raw, _ := io.ReadAll(resp.Body)
	_ = jsonUnmarshal(raw, &out.body)
	return out
}

func (b *browser) raw(path string) (int, nethttp.Header) {
	b.h.t.Helper()
	req := httptest.NewRequest("GET", path, nil)
	for name, value := range b.cookies {
		req.AddCookie(&nethttp.Cookie{Name: name, Value: value})
	}
	resp, err := b.h.app.Test(req, fiber.TestConfig{Timeout: 10 * time.Second})
	if err != nil {
		b.h.t.Fatal(err)
	}
	return resp.StatusCode, resp.Header
}

type world struct {
	h       *harness
	owner   *browser
	nadia   *browser
	project string
	slug    string
	need    string
}

func newWorld(t *testing.T) *world {
	h := newHarness(t)
	owner := h.signedIn("owner")
	h.exec(`UPDATE users SET program = 'Information Systems' WHERE id = $1`, nadiaID)
	nadia := h.signedIn("student")
	h.exec(`UPDATE users SET program = 'Information Systems' WHERE id = $1`, nadiaID)
	for i, skill := range []string{"Python", "Survey design", "Data cleaning", "Figma"} {
		h.exec(`INSERT INTO skills (name) VALUES ($1) ON CONFLICT DO NOTHING`, skill)
		h.exec(`INSERT INTO user_skills (user_id, skill_id, position) SELECT $1, id, $3 FROM skills WHERE name = $2`, nadiaID, skill, i)
	}
	id := createProject(t, owner)
	need := data(owner.do("POST", "/api/v1/owner/projects/"+id+"/needs", assistantNeed()))["id"].(string)
	owner.do("POST", "/api/v1/owner/projects/"+id+"/needs", map[string]any{
		"type": "assistant", "title": "Hardware assistant", "creditRoles": []string{"resources"}, "skills": []string{"Soldering", "Python"},
		"hoursPerWeek": 4, "durationWeeks": 6, "slots": 1, "workMode": "onsite", "applyBy": "2026-12-20",
	})
	owner.do("POST", "/api/v1/owner/projects/"+id+"/needs", map[string]any{"type": "informant", "title": "Commuting students", "informantTarget": 20, "sessionMinutes": 30, "informantMode": "both"})
	published := data(owner.do("POST", "/api/v1/owner/projects/"+id+"/publish", nil))
	return &world{h: h, owner: owner, nadia: nadia, project: id, slug: published["slug"].(string), need: need}
}

func application() map[string]any {
	return map[string]any{
		"motivation":    "I ran a 200-person survey for my statistics course and cleaned the data in Python.",
		"hoursPerWeek":  6,
		"availableFrom": "2026-12-01",
		"preferredDays": []string{"weekdays", "saturday"},
		"shareProfile":  true,
	}
}

func TestExplore_F3_1_SortsByMatchAndShowsPercent(t *testing.T) {
	w := newWorld(t)
	res := w.nadia.do("GET", "/api/v1/needs", nil)
	cards := res.body["data"].([]any)
	if res.status != 200 || len(cards) != 3 || res.body["meta"].(map[string]any)["projectCount"] != float64(1) {
		t.Fatalf("explore: %d %v", res.status, res.body)
	}
	first := cards[0].(map[string]any)
	second := cards[1].(map[string]any)
	if first["matchPercent"] != float64(100) || second["matchPercent"] != float64(60) {
		t.Fatalf("match order: %v, %v", first["matchPercent"], second["matchPercent"])
	}
	if _, ok := cards[2].(map[string]any)["matchPercent"]; ok {
		t.Fatal("informant needs have no match percentage")
	}
	if first["owner"].(map[string]any)["name"] != "Dr. Rina Kartika" || first["project"].(map[string]any)["slug"] != w.slug {
		t.Fatalf("card: %v", first)
	}
	filtered := w.nadia.do("GET", "/api/v1/needs?type=assistant&maxHours=5&workMode=onsite", nil)
	if list := filtered.body["data"].([]any); len(list) != 1 || list[0].(map[string]any)["need"].(map[string]any)["title"] != "Hardware assistant" {
		t.Fatalf("filters: %v", filtered.body)
	}
	if res := w.nadia.do("GET", "/api/v1/needs?q=commuting&pageSize=1&page=2", nil); len(res.body["data"].([]any)) != 1 || res.body["meta"].(map[string]any)["total"] != float64(3) {
		t.Fatalf("search and paging: %v", res.body)
	}
	if res := w.owner.do("GET", "/api/v1/needs", nil); res.status != 403 {
		t.Fatalf("owner-only account on explore: %d", res.status)
	}
}

func TestExplore_F3_1_SearchMatchesResearcherNameAndSkills(t *testing.T) {
	w := newWorld(t)
	if res := w.nadia.do("GET", "/api/v1/needs?q=rina%20kartika", nil); len(res.body["data"].([]any)) != 3 {
		t.Fatalf("search by researcher name: %v", res.body)
	}
	res := w.nadia.do("GET", "/api/v1/needs?q=solder", nil)
	if list := res.body["data"].([]any); len(list) != 1 || list[0].(map[string]any)["need"].(map[string]any)["title"] != "Hardware assistant" {
		t.Fatalf("search by skill: %v", res.body)
	}
	if res := w.nadia.do("GET", "/api/v1/needs?q=nobody%20by%20this%20name", nil); len(res.body["data"].([]any)) != 0 {
		t.Fatalf("unmatched search: %v", res.body)
	}
}

func TestApply_F3_5_OneActiveApplicationPerNeed(t *testing.T) {
	w := newWorld(t)
	first := w.nadia.do("POST", "/api/v1/needs/"+w.need+"/applications", application())
	d := data(first)
	if first.status != 201 || d["status"] != "submitted" || d["matchPercent"] != float64(100) || d["canWithdraw"] != true {
		t.Fatalf("apply: %d %v", first.status, first.body)
	}
	if again := w.nadia.do("POST", "/api/v1/needs/"+w.need+"/applications", application()); again.status != 409 || errorCode(again) != "already_applied" {
		t.Fatalf("second application: %d %v", again.status, again.body)
	}
	detail := data(w.nadia.do("GET", "/api/v1/student/projects/"+w.slug, nil))
	mine := detail["needs"].([]any)[0].(map[string]any)["myApplication"].(map[string]any)
	if mine["status"] != "submitted" {
		t.Fatalf("student project detail: %v", detail)
	}

	withdrawn := w.nadia.do("POST", "/api/v1/student/applications/"+d["id"].(string)+"/withdraw", nil)
	if data(withdrawn)["status"] != "withdrawn" || data(withdrawn)["canWithdraw"] != false {
		t.Fatalf("withdraw: %v", withdrawn.body)
	}
	if again := w.nadia.do("POST", "/api/v1/needs/"+w.need+"/applications", application()); again.status != 201 {
		t.Fatalf("applying again after withdrawing: %d %v", again.status, again.body)
	}
	mineList := w.nadia.do("GET", "/api/v1/student/applications?tab=closed", nil)
	counts := mineList.body["meta"].(map[string]any)["counts"].(map[string]any)
	if counts["all"] != float64(2) || counts["closed"] != float64(1) || len(mineList.body["data"].([]any)) != 1 {
		t.Fatalf("my applications: %v", mineList.body)
	}
}

func TestApply_F3_5_OwnerCannotApplyToOwnProject(t *testing.T) {
	h := newHarness(t)
	fajar := h.signedIn("both")
	id := createProject(t, fajar)
	need := data(fajar.do("POST", "/api/v1/owner/projects/"+id+"/needs", assistantNeed()))["id"].(string)
	fajar.do("POST", "/api/v1/owner/projects/"+id+"/publish", nil)
	res := fajar.do("POST", "/api/v1/needs/"+need+"/applications", application())
	if res.status != 403 || errorCode(res) != "cannot_apply_own_project" {
		t.Fatalf("own project: %d %v", res.status, res.body)
	}
}

func TestApply_ValidationAndClosedNeeds(t *testing.T) {
	w := newWorld(t)
	bad := application()
	bad["motivation"] = "Too short"
	bad["shareProfile"] = false
	if res := w.nadia.do("POST", "/api/v1/needs/"+w.need+"/applications", bad); fieldErrors(res)["motivation"] == nil || fieldErrors(res)["shareProfile"] == nil {
		t.Fatalf("validation: %v", res.body)
	}
	w.h.exec(`UPDATE needs SET apply_by = '2026-11-20' WHERE id = $1`, w.need)
	if res := w.nadia.do("POST", "/api/v1/needs/"+w.need+"/applications", application()); res.status != 409 {
		t.Fatalf("apply after apply-by: %d %v", res.status, res.body)
	}
}

func TestDecision_F3_AcceptCreatesAgreementDraftAndRevealsEmail(t *testing.T) {
	w := newWorld(t)
	appID := data(w.nadia.do("POST", "/api/v1/needs/"+w.need+"/applications", application()))["id"].(string)

	if got := data(w.owner.do("GET", "/api/v1/owner/projects/"+w.project, nil))["applicantCount"]; got != float64(1) {
		t.Fatalf("project applicant count: %v", got)
	}
	list := w.owner.do("GET", "/api/v1/owner/needs/"+w.need+"/applications", nil)
	summary := list.body["data"].([]any)[0].(map[string]any)
	if summary["student"].(map[string]any)["initials"] != "NP" || summary["matchPercent"] != float64(100) {
		t.Fatalf("applicants: %v", list.body)
	}
	detail := data(w.owner.do("GET", "/api/v1/owner/applications/"+appID, nil))
	if _, ok := detail["email"]; ok {
		t.Fatal("email visible before acceptance")
	}
	skills := detail["skillsAgainstNeed"].([]any)
	if len(skills) != 2 || skills[0].(map[string]any)["matched"] != true {
		t.Fatalf("skills against need: %v", skills)
	}
	if res := w.owner.do("POST", "/api/v1/owner/applications/"+appID+"/decision", map[string]any{"action": "shortlist"}); data(res)["application"].(map[string]any)["status"] != "shortlisted" {
		t.Fatalf("shortlist: %v", res.body)
	}
	accepted := w.owner.do("POST", "/api/v1/owner/applications/"+appID+"/decision", map[string]any{"action": "accept"})
	d := data(accepted)
	app := d["application"].(map[string]any)
	if accepted.status != 200 || app["status"] != "accepted" || app["email"] != "nadia.putri@student.demo.ac.id" || d["agreementId"] == nil {
		t.Fatalf("accept: %d %v", accepted.status, accepted.body)
	}
	if n := w.h.count(`SELECT count(*) FROM agreements WHERE id = $1 AND status = 'draft' AND pending_version_no = 1 AND code = 'PH-AGR-0001'`, d["agreementId"]); n != 1 {
		t.Fatal("agreement draft not created")
	}
	if n := w.h.count(`SELECT count(*) FROM agreement_versions v JOIN agreement_version_roles r ON r.version_id = v.id
	                    WHERE v.agreement_id = $1 AND v.version_no = 1 AND v.status = 'draft' AND v.hours_per_week = 6
	                      AND v.start_date = '2026-12-01' AND v.recognition_ack AND r.degree = 'supporting'`, d["agreementId"]); n != 3 {
		t.Fatalf("version 1 prefilled from the need: %d roles", n)
	}
	studentView := data(w.nadia.do("GET", "/api/v1/student/applications", nil).bodyItem(0))
	timeline := studentView["timeline"].([]any)
	if studentView["status"] != "accepted" || len(timeline) != 3 || timeline[2].(map[string]any)["hint"] != "Next: review the Research Agreement." {
		t.Fatalf("student sees accepted: %v", studentView)
	}
	if res := w.owner.do("POST", "/api/v1/owner/applications/"+appID+"/decision", map[string]any{"action": "decline", "reason": "Too late, already accepted."}); res.status != 409 {
		t.Fatalf("decline after accept: %d", res.status)
	}
}

func TestDecision_F3_DeclineNeedsAReasonTheStudentCanRead(t *testing.T) {
	w := newWorld(t)
	appID := data(w.nadia.do("POST", "/api/v1/needs/"+w.need+"/applications", application()))["id"].(string)
	path := "/api/v1/owner/applications/" + appID + "/decision"
	for _, reason := range []string{"", "   ", "no"} {
		res := w.owner.do("POST", path, map[string]any{"action": "decline", "reason": reason})
		if res.status != 422 || fieldErrors(res)["reason"] == nil {
			t.Fatalf("decline with reason %q: %d %v", reason, res.status, res.body)
		}
	}
	if res := w.owner.do("POST", "/api/v1/owner/applications/bulk-decision", map[string]any{"ids": []string{appID}, "action": "decline"}); res.status != 422 || fieldErrors(res)["reason"] == nil {
		t.Fatalf("bulk decline without reason: %d %v", res.status, res.body)
	}
	declined := w.owner.do("POST", path, map[string]any{"action": "decline", "reason": "  We need someone with field experience in Bekasi.  "})
	if app := data(declined)["application"].(map[string]any); declined.status != 200 || app["declineReason"] != "We need someone with field experience in Bekasi." {
		t.Fatalf("decline: %d %v", declined.status, declined.body)
	}
	studentView := data(w.nadia.do("GET", "/api/v1/student/applications", nil).bodyItem(0))
	if studentView["status"] != "declined" || studentView["declineReason"] != "We need someone with field experience in Bekasi." {
		t.Fatalf("student sees the reason: %v", studentView)
	}
}

func (r response) bodyItem(i int) response {
	list, _ := r.body["data"].([]any)
	item, _ := list[i].(map[string]any)
	return response{status: r.status, body: map[string]any{"data": item}}
}

func TestDecision_SlotsFillAndBulkDecline(t *testing.T) {
	w := newWorld(t)
	w.h.seedPersona(bimaID, "bima.santoso@student.demo.ac.id", "Bima Santoso", true, false)
	w.h.exec(`INSERT INTO users (id, email, email_domain, name, is_student, onboarded_at)
	          VALUES ('019a0000-0000-7000-8000-000000000006', 'clara.wijaya@student.demo.ac.id', 'student.demo.ac.id', 'Clara Wijaya', true, now())`)
	ids := []string{}
	for _, email := range []string{"nadia.putri@student.demo.ac.id", "bima.santoso@student.demo.ac.id", "clara.wijaya@student.demo.ac.id"} {
		w.h.exec(`INSERT INTO applications (id, need_id, student_id, motivation, hours_per_week, available_from, share_profile, match_percent)
		          SELECT gen_random_uuid(), $1, id, 'I have done survey fieldwork before and enjoy it.', 6, '2026-12-01', true, 50
		          FROM users WHERE email = $2`, w.need, email)
		var id string
		_ = w.h.pool.QueryRow(t.Context(), `SELECT a.id::text FROM applications a JOIN users u ON u.id = a.student_id WHERE u.email = $1`, email).Scan(&id)
		ids = append(ids, id)
	}
	for _, id := range ids[:2] {
		if res := w.owner.do("POST", "/api/v1/owner/applications/"+id+"/decision", map[string]any{"action": "accept"}); res.status != 200 {
			t.Fatalf("accept: %d %v", res.status, res.body)
		}
	}
	if res := w.owner.do("POST", "/api/v1/owner/applications/"+ids[2]+"/decision", map[string]any{"action": "accept"}); errorCode(res) != "no_slots_left" {
		t.Fatalf("third accept on 2 slots: %d %v", res.status, res.body)
	}
	if n := w.h.count(`SELECT count(*) FROM needs WHERE id = $1 AND status = 'filled'`, w.need); n != 1 {
		t.Fatal("need should be filled")
	}
	bulk := w.owner.do("POST", "/api/v1/owner/applications/bulk-decision", map[string]any{"ids": []string{ids[2], ids[0], "019a0000-0000-7000-8000-0000000000ff"}, "action": "decline", "reason": "All slots are filled."})
	results := bulk.body["data"].([]any)
	if results[0].(map[string]any)["ok"] != true || results[1].(map[string]any)["errorCode"] != "invalid_transition" || results[2].(map[string]any)["errorCode"] != "not_found" {
		t.Fatalf("bulk: %v", bulk.body)
	}
	if res := w.nadia.do("GET", "/api/v1/owner/applications/"+ids[0], nil); res.status != 403 {
		t.Fatalf("student reading owner endpoint: %d", res.status)
	}
}

func TestFiles_CVUploadAndPartiesOnlyDownload(t *testing.T) {
	w := newWorld(t)
	pdf := append([]byte("%PDF-1.7\n"), bytes.Repeat([]byte("x"), 100)...)
	if res := w.nadia.upload("cv", "cv.pdf", []byte("not really a pdf")); res.status != 415 {
		t.Fatalf("fake PDF: %d %v", res.status, res.body)
	}
	if res := w.nadia.upload("cv", "cv.png", pdf); res.status != 415 {
		t.Fatalf("CV must be PDF: %d", res.status)
	}
	if res := w.nadia.upload("cv", "cv.pdf", append([]byte("%PDF-"), make([]byte, 5<<20)...)); res.status != 413 {
		t.Fatalf("CV over 5 MB: %d", res.status)
	}
	up := w.nadia.upload("cv", "Nadia CV.pdf", pdf)
	file := data(up)
	if up.status != 201 || file["mime"] != "application/pdf" || file["name"] != "Nadia CV.pdf" {
		t.Fatalf("upload: %d %v", up.status, up.body)
	}
	app := application()
	app["cvFileId"] = file["id"]
	appID := data(w.nadia.do("POST", "/api/v1/needs/"+w.need+"/applications", app))["id"].(string)

	if status, header := w.owner.raw("/api/v1/files/" + file["id"].(string)); status != 200 ||
		header.Get("Content-Security-Policy") != "sandbox" || header.Get("Content-Disposition") != `attachment; filename="Nadia CV.pdf"` {
		t.Fatalf("owner download: %d %v", status, header)
	}
	if cv := data(w.owner.do("GET", "/api/v1/owner/applications/"+appID, nil))["cv"].(map[string]any); cv["id"] != file["id"] {
		t.Fatalf("cv in detail: %v", cv)
	}
	stranger := w.h.signedIn("both")
	if status, _ := stranger.raw("/api/v1/files/" + file["id"].(string)); status != 404 {
		t.Fatalf("stranger download: %d", status)
	}
	other := stranger.upload("cv", "mine.pdf", pdf)
	app["cvFileId"] = data(other)["id"]
	if res := w.nadia.do("POST", "/api/v1/needs/"+w.need+"/applications", app); fieldErrors(res)["cvFileId"] == nil && errorCode(res) != "already_applied" {
		t.Fatalf("using someone else's CV: %v", res.body)
	}
}
