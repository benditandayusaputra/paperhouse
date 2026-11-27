//go:build integration

package http

import (
	"bytes"
	"encoding/csv"
	"encoding/json"
	"io"
	nethttp "net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gofiber/fiber/v3"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/oidc"
)

func (b *browser) text(path string) (int, nethttp.Header, string) {
	b.h.t.Helper()
	req := httptest.NewRequest("GET", path, nil)
	for name, value := range b.cookies {
		req.AddCookie(&nethttp.Cookie{Name: name, Value: value})
	}
	resp, err := b.h.app.Test(req, fiber.TestConfig{Timeout: 10 * time.Second})
	if err != nil {
		b.h.t.Fatal(err)
	}
	raw, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, resp.Header, string(raw)
}

func list(r response) []any {
	items, _ := r.body["data"].([]any)
	return items
}

func total(r response) float64 {
	meta, _ := r.body["meta"].(map[string]any)
	n, _ := meta["total"].(float64)
	return n
}

func TestAdmin_F11_1_RemovingADomainBlocksSignInButKeepsVerifyLinksValid(t *testing.T) {
	w, _, slug := signedPortfolio(t)
	admin := w.h.signedIn("admin")

	domains := list(admin.do("GET", "/api/v1/admin/domains", nil))
	students := map[string]any{}
	for _, d := range domains {
		if d.(map[string]any)["domain"] == "student.demo.ac.id" {
			students = d.(map[string]any)
		}
	}
	if students["userCount"] != float64(1) || students["audience"] != "students" {
		t.Fatalf("domains: %v", domains)
	}

	wrong := admin.do("DELETE", "/api/v1/admin/domains/student.demo.ac.id", map[string]any{"confirm": "student.demo"})
	if wrong.status != 422 || fieldErrors(wrong)["confirm"] == nil {
		t.Fatalf("typed confirm mismatch: %d %v", wrong.status, wrong.body)
	}
	if res := admin.do("DELETE", "/api/v1/admin/domains/student.demo.ac.id", map[string]any{"confirm": "student.demo.ac.id"}); res.status != 204 {
		t.Fatalf("remove: %d %v", res.status, res.body)
	}
	if res := admin.do("DELETE", "/api/v1/admin/domains/student.demo.ac.id", map[string]any{"confirm": "student.demo.ac.id"}); res.status != 404 {
		t.Fatalf("remove twice: %d", res.status)
	}

	res := w.h.browser().googleSignIn(oidc.Identity{Subject: "g-9", Email: "late.student@student.demo.ac.id", EmailVerified: true, Name: "Late Student"})
	if res.location != "http://web.test/signin/not-allowed" {
		t.Fatalf("sign-in after removal: %d %s", res.status, res.location)
	}
	if v := verify(t, w, slug); v["status"] != "valid" {
		t.Fatalf("verify after removal: %v", v)
	}
	if n := w.h.count(`SELECT count(*) FROM audit_events WHERE action = 'domain_removed' AND subject_id = 'student.demo.ac.id' AND actor_label = 'Yusuf Hakim'`); n != 1 {
		t.Fatalf("domain_removed audit events: %d", n)
	}
}

func TestAdmin_F11_1_AddDomainNormalisesAndRejectsDuplicates(t *testing.T) {
	h := newHarness(t)
	admin := h.signedIn("admin")
	added := admin.do("POST", "/api/v1/admin/domains", map[string]any{"domain": " Research.Demo.ac.id ", "audience": "staff"})
	if added.status != 201 || data(added)["domain"] != "research.demo.ac.id" || data(added)["addedBy"] != "Yusuf Hakim" {
		t.Fatalf("add: %d %v", added.status, added.body)
	}
	if dup := admin.do("POST", "/api/v1/admin/domains", map[string]any{"domain": "research.demo.ac.id", "audience": "staff"}); dup.status != 422 || fieldErrors(dup)["domain"] == nil {
		t.Fatalf("duplicate: %d %v", dup.status, dup.body)
	}
	bad := admin.do("POST", "/api/v1/admin/domains", map[string]any{"domain": "not a domain", "audience": "alumni"})
	if bad.status != 422 || fieldErrors(bad)["domain"] == nil || fieldErrors(bad)["audience"] == nil {
		t.Fatalf("invalid: %d %v", bad.status, bad.body)
	}
	res := h.browser().googleSignIn(oidc.Identity{Subject: "g-10", Email: "new.lecturer@research.demo.ac.id", EmailVerified: true, Name: "New Lecturer"})
	if res.location != "http://web.test/onboarding" {
		t.Fatalf("sign-in on the added domain: %d %s", res.status, res.location)
	}
}

func TestAdmin_F11_2_BlockedAttemptsGroupedByDomainWithoutNames(t *testing.T) {
	h := newHarness(t)
	for _, email := range []string{"a@gmail.com", "b@gmail.com", "c@alumni.demo.ac.id"} {
		h.browser().googleSignIn(oidc.Identity{Subject: email, Email: email, EmailVerified: true, Name: "Blocked Person"})
	}
	h.exec(`INSERT INTO blocked_signins (domain, day, count) VALUES ('old.example.com', current_date - 30, 5)`)
	admin := h.signedIn("admin")
	res := admin.do("GET", "/api/v1/admin/blocked-signins", nil)
	rows := list(res)
	if res.status != 200 || len(rows) != 2 {
		t.Fatalf("blocked: %d %v", res.status, res.body)
	}
	first := rows[0].(map[string]any)
	if first["domain"] != "gmail.com" || first["attempts"] != float64(2) || first["lastAttemptOn"] == "" {
		t.Fatalf("grouping: %v", rows)
	}
	if strings.Contains(strings.ToLower(toJSON(t, res.body)), "blocked person") {
		t.Fatal("names leaked into blocked attempts")
	}
	if bad := admin.do("GET", "/api/v1/admin/blocked-signins?days=500", nil); bad.status != 422 {
		t.Fatalf("days bound: %d", bad.status)
	}
}

func TestAdmin_F11_3_AuditFiltersAndCSVMatchTheList(t *testing.T) {
	w, _, _ := signedPortfolio(t)
	w.h.exec(`INSERT INTO audit_events (actor_label, action, subject_type, subject_id, subject_label) VALUES ('=HYPERLINK("x")', 'edited', 'need', '1', '+cmd')`)
	admin := w.h.signedIn("admin")

	verified := admin.do("GET", "/api/v1/admin/audit?action=verified&pageSize=2", nil)
	if verified.status != 200 || total(verified) != 3 || len(list(verified)) != 2 {
		t.Fatalf("filter: %d %v", verified.status, verified.body)
	}
	first := list(verified)[0].(map[string]any)
	if first["actorLabel"] != "Dr. Rina Kartika" || first["hash"] == "" || !strings.Contains(first["subjectLabel"].(string), "week 3") {
		t.Fatalf("newest first with hash: %v", first)
	}

	status, header, body := admin.text("/api/v1/admin/audit.csv?action=verified,signed")
	if status != 200 || !strings.HasPrefix(header.Get("Content-Type"), "text/csv") || !strings.HasPrefix(header.Get("Content-Disposition"), "attachment;") {
		t.Fatalf("csv: %d %v", status, header)
	}
	records, err := csv.NewReader(strings.NewReader(body)).ReadAll()
	if err != nil {
		t.Fatal(err)
	}
	same := admin.do("GET", "/api/v1/admin/audit?action=verified,signed&pageSize=100", nil)
	if want := w.h.count(`SELECT count(*) FROM audit_events WHERE action IN ('verified', 'signed')`); len(records)-1 != want || int(total(same)) != want {
		t.Fatalf("csv rows %d, list total %v", len(records)-1, total(same))
	}
	for i, item := range list(same) {
		e := item.(map[string]any)
		if records[i+1][6] != e["subjectLabel"] || records[i+1][3] != e["action"] {
			t.Fatalf("row %d: %v vs %v", i, records[i+1], e)
		}
	}

	_, _, edited := admin.text("/api/v1/admin/audit.csv?action=edited")
	if !strings.Contains(edited, `'=HYPERLINK`) || !strings.Contains(edited, `'+cmd`) {
		t.Fatalf("formula cells not neutralised: %s", edited)
	}
	if q := admin.do("GET", "/api/v1/admin/audit?q=week%201", nil); total(q) == 0 {
		t.Fatal("search by record label found nothing")
	}
	if q := admin.do("GET", "/api/v1/admin/audit?q=%25", nil); total(q) != 0 {
		t.Fatalf("percent should match literally, got %v", total(q))
	}
	if bad := admin.do("GET", "/api/v1/admin/audit?action=dropped", nil); bad.status != 422 {
		t.Fatalf("unknown action: %d", bad.status)
	}
	if bad := admin.do("GET", "/api/v1/admin/audit?from=2026-12-10&to=2026-12-01", nil); bad.status != 422 {
		t.Fatalf("reversed range: %d", bad.status)
	}
}

func TestAdmin_F11_4_UsersSearchShowsDeletionRequests(t *testing.T) {
	h := newHarness(t)
	nadia := h.signedIn("student")
	h.signedIn("owner")
	for range 2 {
		if res := nadia.do("POST", "/api/v1/me/deletion-request", nil); res.status != 202 {
			t.Fatalf("deletion request: %d", res.status)
		}
	}
	if n := h.count(`SELECT count(*) FROM deletion_requests WHERE user_id = $1`, nadiaID); n != 1 {
		t.Fatalf("deletion requests: %d", n)
	}
	if n := h.count(`SELECT count(*) FROM audit_events WHERE action = 'account_deletion_requested'`); n != 1 {
		t.Fatalf("deletion audit events: %d", n)
	}
	photo := data(nadia.upload("avatar", "me.png", pngBytes()))["id"].(string)
	nadia.do("PUT", "/api/v1/me/avatar", map[string]any{"fileId": photo})
	admin := h.signedIn("admin")
	found := admin.do("GET", "/api/v1/admin/users?q=nadia", nil)
	if total(found) != 1 || list(found)[0].(map[string]any)["deletionRequested"] != true ||
		list(found)[0].(map[string]any)["avatarUrl"] != "/api/v1/files/"+photo {
		t.Fatalf("search: %v", found.body)
	}
	if all := admin.do("GET", "/api/v1/admin/users", nil); total(all) != 3 {
		t.Fatalf("all users: %v", all.body)
	}
	if wildcard := admin.do("GET", "/api/v1/admin/users?q=_", nil); total(wildcard) != 0 {
		t.Fatalf("underscore should match literally: %v", total(wildcard))
	}
}

func TestAdmin_SPEC9_5_OnlyAdminsReachAdminEndpoints(t *testing.T) {
	h := newHarness(t)
	for _, persona := range []string{"student", "owner"} {
		b := h.signedIn(persona)
		for _, path := range []string{"/api/v1/admin/domains", "/api/v1/admin/users", "/api/v1/admin/audit", "/api/v1/admin/blocked-signins"} {
			if res := b.do("GET", path, nil); res.status != 403 {
				t.Fatalf("%s %s: %d", persona, path, res.status)
			}
		}
		if status, _, _ := b.text("/api/v1/admin/audit.csv"); status != 403 {
			t.Fatalf("%s csv: %d", persona, status)
		}
		if res := b.do("DELETE", "/api/v1/admin/domains/demo.ac.id", map[string]any{"confirm": "demo.ac.id"}); res.status != 403 {
			t.Fatalf("%s remove: %d", persona, res.status)
		}
	}
	if n := h.count(`SELECT count(*) FROM campus_domains`); n != 2 {
		t.Fatalf("domains changed: %d", n)
	}
}

func TestMe_F1_7_ProfileAndPrivacyEdits(t *testing.T) {
	w := newWorld(t)
	res := w.nadia.do("PATCH", "/api/v1/me/profile", map[string]any{"bio": "Urban mobility data.", "skills": []string{"Python", "GIS"}})
	me := data(res)
	if res.status != 200 || me["bio"] != "Urban mobility data." || me["program"] != "Information Systems" || len(me["skills"].([]any)) != 2 {
		t.Fatalf("profile: %d %v", res.status, res.body)
	}
	keep := data(w.nadia.do("PATCH", "/api/v1/me/profile", map[string]any{"semester": 6}))
	if keep["semester"] != float64(6) || len(keep["skills"].([]any)) != 2 || keep["bio"] != "Urban mobility data." {
		t.Fatalf("partial patch lost fields: %v", keep)
	}
	bad := w.nadia.do("PATCH", "/api/v1/me/profile", map[string]any{"name": "N", "bio": strings.Repeat("a", 281)})
	if bad.status != 422 || fieldErrors(bad)["name"] == nil || fieldErrors(bad)["bio"] == nil {
		t.Fatalf("invalid profile: %d %v", bad.status, bad.body)
	}

	privacy := data(w.nadia.do("PATCH", "/api/v1/me/privacy", map[string]any{"portfolioMode": "never", "emailNotifications": false}))
	p := privacy["privacy"].(map[string]any)
	if p["portfolioMode"] != "never" || p["emailNotifications"] != false || p["discoverable"] != false {
		t.Fatalf("privacy: %v", privacy)
	}
	if res := w.nadia.do("PATCH", "/api/v1/me/privacy", map[string]any{"portfolioMode": "everyone"}); res.status != 422 {
		t.Fatalf("invalid mode: %d", res.status)
	}
	if res := w.nadia.do("POST", "/api/v1/student/portfolio/sign", nil); errorCode(res) != "portfolio_mode_never" {
		t.Fatalf("sign with never: %v", res.body)
	}
}

func toJSON(t *testing.T, v any) string {
	t.Helper()
	raw, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	return string(raw)
}

func pngBytes() []byte {
	return append([]byte("\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"), bytes.Repeat([]byte{0}, 64)...)
}

func TestMe_F1_7_ProfilePhotoUploadSetAndRemove(t *testing.T) {
	h := newHarness(t)
	nadia := h.signedIn("student")
	owner := h.signedIn("owner")

	if res := nadia.upload("avatar", "cv.pdf", []byte("%PDF-1.4 hello")); res.status != 415 {
		t.Fatalf("pdf as avatar: %d %v", res.status, res.body)
	}
	if res := nadia.upload("avatar", "big.png", append(pngBytes(), bytes.Repeat([]byte{1}, 2<<20)...)); res.status != 413 {
		t.Fatalf("oversized avatar: %d", res.status)
	}
	up := nadia.upload("avatar", "me.png", pngBytes())
	if up.status != 201 {
		t.Fatalf("upload: %d %v", up.status, up.body)
	}
	fileID := data(up)["id"].(string)

	if res := owner.do("PUT", "/api/v1/me/avatar", map[string]any{"fileId": fileID}); res.status != 422 {
		t.Fatalf("someone else's file: %d", res.status)
	}
	set := nadia.do("PUT", "/api/v1/me/avatar", map[string]any{"fileId": fileID})
	if set.status != 200 || data(set)["avatarUrl"] != "/api/v1/files/"+fileID {
		t.Fatalf("set: %d %v", set.status, set.body)
	}
	if status, header := owner.raw("/api/v1/files/" + fileID); status != 200 || header.Get("Content-Type") != "image/png" {
		t.Fatalf("other users see the photo: %d %v", status, header)
	}
	if status, _ := h.browser().raw("/api/v1/files/" + fileID); status != 401 {
		t.Fatalf("anonymous photo read: %d", status)
	}
	removed := nadia.do("DELETE", "/api/v1/me/avatar", nil)
	if removed.status != 200 || data(removed)["avatarUrl"] != nil {
		t.Fatalf("remove: %d %v", removed.status, removed.body)
	}
	if status, _ := owner.raw("/api/v1/files/" + fileID); status != 404 {
		t.Fatalf("removed photo still readable by others: %d", status)
	}
}
