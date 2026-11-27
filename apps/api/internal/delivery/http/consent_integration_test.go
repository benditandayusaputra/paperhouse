//go:build integration

package http

import (
	"strings"
	"testing"
)

func informantNeed(t *testing.T, w *world) string {
	t.Helper()
	project := data(w.owner.do("GET", "/api/v1/owner/projects/"+w.project, nil))
	for _, n := range project["needs"].([]any) {
		need := n.(map[string]any)
		if need["type"] == "informant" {
			return need["id"].(string)
		}
	}
	t.Fatal("no informant need")
	return ""
}

func sessionBody(need string, slots int) map[string]any {
	return map[string]any{
		"needId": need, "topic": "Commuting from Bekasi", "place": "Library room 3", "isOnline": false,
		"startsAt": "2026-12-05T02:00:00Z", "endsAt": "2026-12-05T02:30:00Z", "slots": slots, "status": "open",
		"consent": map[string]any{
			"version": "v1.2", "why": "We map how students travel.", "whatWeRecord": "Audio and notes.",
			"retention": "Deleted after the thesis defence.", "rights": "Withdraw any time.", "retainUntil": "2027-06-30",
		},
	}
}

func TestConsent_F8_3_DetailsOnlyAfterConsentStoredWithTimestamp(t *testing.T) {
	w := newWorld(t)
	need := informantNeed(t, w)
	created := w.owner.do("POST", "/api/v1/owner/projects/"+w.project+"/sessions", sessionBody(need, 2))
	if created.status != 201 {
		t.Fatalf("session: %d %v", created.status, created.body)
	}
	slug := data(created)["slug"].(string)

	informant := w.h.browser()
	informant.primeCSRF()
	page := informant.do("GET", "/api/v1/public/sessions/"+slug, nil)
	raw := toJSON(t, page.body)
	if page.status != 200 || strings.Contains(raw, "Library room 3") || strings.Contains(raw, "2026-12-05") || strings.Contains(raw, "rina.kartika") {
		t.Fatalf("public page leaks details: %d %s", page.status, raw)
	}
	if data(page)["slotsLeft"] != float64(2) || data(page)["durationMinutes"] != float64(30) {
		t.Fatalf("public page: %v", page.body)
	}

	if res := informant.do("POST", "/api/v1/public/sessions/"+slug+"/consents", map[string]any{"agree": true, "consentVersion": "v1.1"}); res.status != 409 {
		t.Fatalf("old consent version: %d %v", res.status, res.body)
	}
	given := informant.do("POST", "/api/v1/public/sessions/"+slug+"/consents", map[string]any{"agree": true, "consentVersion": "v1.2"})
	receipt := data(given)
	session, _ := receipt["session"].(map[string]any)
	if given.status != 201 || receipt["code"] != "INF-01" || receipt["agreedAt"] == nil || receipt["receiptToken"] == nil ||
		session["place"] != "Library room 3" || session["ownerEmail"] != "rina.kartika@demo.ac.id" {
		t.Fatalf("consent: %d %v", given.status, given.body)
	}
	token := receipt["receiptToken"].(string)
	if n := w.h.count(`SELECT count(*) FROM consents WHERE receipt_token_hash = sha256($1::bytea)`, token); n != 1 {
		t.Fatalf("token not stored as a hash: %d", n)
	}
	if n := w.h.count(`SELECT count(*) FROM consents WHERE encode(receipt_token_hash, 'escape') LIKE '%' || $1 || '%'`, token); n != 0 {
		t.Fatal("raw token stored")
	}
	if again := informant.do("GET", "/api/v1/public/consents/"+token, nil); data(again)["receiptToken"] != nil || data(again)["status"] != "consented" {
		t.Fatalf("receipt: %v", again.body)
	}

	second := w.h.browser()
	second.primeCSRF()
	if res := second.do("POST", "/api/v1/public/sessions/"+slug+"/consents", map[string]any{"agree": true, "consentVersion": "v1.2"}); data(res)["code"] != "INF-02" {
		t.Fatalf("second consent: %v", res.body)
	}
	third := w.h.browser()
	third.primeCSRF()
	if res := third.do("POST", "/api/v1/public/sessions/"+slug+"/consents", map[string]any{"agree": true, "consentVersion": "v1.2"}); res.status != 409 || errorCode(res) != "no_slots_left" {
		t.Fatalf("full session: %d %v", res.status, res.body)
	}

	withdrawn := informant.do("POST", "/api/v1/public/consents/"+token+"/withdraw", nil)
	if withdrawn.status != 200 || data(withdrawn)["status"] != "withdrawn" || data(withdrawn)["deleteBy"] != "2026-12-04" || data(withdrawn)["session"] != nil {
		t.Fatalf("withdraw: %d %v", withdrawn.status, withdrawn.body)
	}
	if res := third.do("POST", "/api/v1/public/sessions/"+slug+"/consents", map[string]any{"agree": true, "consentVersion": "v1.2"}); data(res)["code"] != "INF-03" {
		t.Fatalf("slot freed after withdrawal: %v", res.body)
	}

	records := w.owner.do("GET", "/api/v1/owner/projects/"+w.project+"/consents", nil)
	if len(list(records)) != 3 || list(records)[0].(map[string]any)["status"] != "withdrawn" {
		t.Fatalf("records: %v", records.body)
	}
	status, _, csv := w.owner.text("/api/v1/owner/projects/" + w.project + "/consents.csv")
	if status != 200 || !strings.HasPrefix(csv, "code,session,agreed_at,status,withdrawn_at,delete_by") || strings.Contains(csv, "Rina") || strings.Count(csv, "\n") != 4 {
		t.Fatalf("csv: %d %s", status, csv)
	}
	if n := w.h.count(`SELECT count(*) FROM audit_events WHERE action IN ('consent_given', 'consent_withdrawn')`); n != 4 {
		t.Fatalf("consent audit events: %d", n)
	}
	if res := w.nadia.do("GET", "/api/v1/owner/projects/"+w.project+"/consents", nil); res.status != 403 {
		t.Fatalf("student reads consents: %d", res.status)
	}
}

func TestConsent_SessionValidationAndDraftIsNotPublic(t *testing.T) {
	w := newWorld(t)
	need := informantNeed(t, w)
	bad := sessionBody(need, 0)
	bad["isOnline"], bad["place"], bad["onlineLink"] = true, "", "http://meet.example"
	res := w.owner.do("POST", "/api/v1/owner/projects/"+w.project+"/sessions", bad)
	if res.status != 422 || fieldErrors(res)["slots"] == nil || fieldErrors(res)["onlineLink"] == nil {
		t.Fatalf("validation: %d %v", res.status, res.body)
	}
	draft := sessionBody(need, 5)
	draft["status"] = "draft"
	slug := data(w.owner.do("POST", "/api/v1/owner/projects/"+w.project+"/sessions", draft))["slug"].(string)
	if res := w.h.browser().do("GET", "/api/v1/public/sessions/"+slug, nil); res.status != 404 {
		t.Fatalf("draft session is public: %d", res.status)
	}
}
