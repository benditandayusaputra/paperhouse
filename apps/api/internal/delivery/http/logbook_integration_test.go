//go:build integration

package http

import (
	"context"
	"testing"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/signer"
)

func activeLogbook(t *testing.T, w *world, student *browser) string {
	t.Helper()
	appID := data(student.do("POST", "/api/v1/needs/"+w.need+"/applications", application()))["id"].(string)
	id := data(w.owner.do("POST", "/api/v1/owner/applications/"+appID+"/decision", map[string]any{"action": "accept"}))["agreementId"].(string)
	body := draftBody(6)
	body["startDate"], body["endDate"] = "2026-11-02", "2026-12-27"
	w.owner.do("PUT", "/api/v1/owner/agreements/"+id+"/draft", body)
	w.owner.do("POST", "/api/v1/owner/agreements/"+id+"/send", versionNo(1))
	if res := student.do("POST", "/api/v1/student/agreements/"+id+"/approve", versionNo(1)); data(res)["status"] != "active" {
		t.Fatalf("agreement not active: %v", res.body)
	}
	return id
}

func entryBody(date string, minutes int, submit bool) map[string]any {
	return map[string]any{
		"workDate": date, "minutes": minutes, "role": "investigation",
		"description": "Ran four commuter interviews at Depok station.", "submit": submit,
	}
}

func TestLogbook_F4_AC1_LoggingBlockedUntilAgreementActive(t *testing.T) {
	w, id := acceptedAgreement(t)
	w.owner.do("PUT", "/api/v1/owner/agreements/"+id+"/draft", draftBody(8))
	w.owner.do("POST", "/api/v1/owner/agreements/"+id+"/send", versionNo(1))
	res := w.nadia.do("POST", "/api/v1/student/agreements/"+id+"/entries", entryBody("2026-11-03", 360, true))
	if res.status != 422 || errorCode(res) != "agreement_not_active" || res.body["error"].(map[string]any)["message"] != "Agreement not active yet." {
		t.Fatalf("logging on an unapproved agreement: %d %v", res.status, res.body)
	}
}

func TestLogbook_F5_ReturnResubmitVerifyAndSign(t *testing.T) {
	w := newWorld(t)
	id := activeLogbook(t, w, w.nadia)
	entries := "/api/v1/student/agreements/" + id + "/entries"

	draft := w.nadia.do("POST", entries, entryBody("2026-11-03", 360, false))
	d := data(draft)
	if draft.status != 201 || d["code"] != "PH-REC-0001" || d["status"] != "draft" || d["weekNo"] != float64(1) || d["dueDate"] != "2026-11-06" {
		t.Fatalf("draft: %d %v", draft.status, draft.body)
	}
	if res := w.nadia.do("POST", entries, entryBody("2026-11-04", 60, true)); errorCode(res) != "entry_exists_for_week" {
		t.Fatalf("second entry for week 1: %v", res.body)
	}
	if res := w.nadia.do("POST", entries, entryBody("2027-02-01", 360, true)); fieldErrors(res)["workDate"] == nil {
		t.Fatalf("date after the agreement period: %v", res.body)
	}
	entryID := d["id"].(string)
	w.nadia.do("POST", "/api/v1/student/entries/"+entryID+"/submit", nil)

	queue := w.owner.do("GET", "/api/v1/owner/verify-queue", nil)
	items := queue.body["data"].([]any)
	if len(items) != 1 || queue.body["meta"].(map[string]any)["pending"] != float64(1) ||
		items[0].(map[string]any)["agreementRole"].(map[string]any)["degree"] != "lead" {
		t.Fatalf("queue: %v", queue.body)
	}
	if res := w.owner.do("POST", "/api/v1/owner/entries/"+entryID+"/return", map[string]any{"note": "ok"}); fieldErrors(res)["note"] == nil {
		t.Fatalf("short return note: %v", res.body)
	}
	returned := data(w.owner.do("POST", "/api/v1/owner/entries/"+entryID+"/return", map[string]any{"note": "Please attach the cleaned CSV."}))
	if returned["status"] != "returned" || returned["current"].(map[string]any)["returnNote"] != "Please attach the cleaned CSV." {
		t.Fatalf("return: %v", returned)
	}
	for status, want := range map[string]int{"pending": 0, "returned": 1, "verified": 0} {
		res := w.owner.do("GET", "/api/v1/owner/verify-queue?status="+status, nil)
		if list := res.body["data"].([]any); res.status != 200 || len(list) != want {
			t.Fatalf("queue %s: %d %v", status, res.status, res.body)
		}
	}
	if res := w.owner.do("GET", "/api/v1/owner/verify-queue?status=draft", nil); res.status != 422 || fieldErrors(res)["status"] == nil {
		t.Fatalf("drafts are not in the owner queue: %d %v", res.status, res.body)
	}
	fix := entryBody("2026-11-03", 390, true)
	resubmitted := data(w.nadia.do("PATCH", "/api/v1/student/entries/"+entryID, fix))
	if resubmitted["status"] != "pending" || len(resubmitted["versions"].([]any)) != 1 {
		t.Fatalf("returned entries are fixed in place: %v", resubmitted)
	}
	verified := data(w.owner.do("POST", "/api/v1/owner/entries/"+entryID+"/verify", nil))
	current := verified["current"].(map[string]any)
	if verified["status"] != "verified" || current["verifiedBy"].(map[string]any)["name"] != "Dr. Rina Kartika" || current["contentHash"] == nil {
		t.Fatalf("verify: %v", verified)
	}
	if res := w.owner.do("POST", "/api/v1/owner/entries/"+entryID+"/verify", nil); res.status != 409 {
		t.Fatalf("verifying twice: %d", res.status)
	}
	if res := w.owner.do("GET", "/api/v1/owner/verify-queue?status=verified", nil); len(res.body["data"].([]any)) != 1 ||
		res.body["data"].([]any)[0].(map[string]any)["entry"].(map[string]any)["status"] != "verified" {
		t.Fatalf("verified tab: %v", res.body)
	}

	var canonical, keyEd, keyML string
	var sigEd, sigML []byte
	if err := w.h.pool.QueryRow(context.Background(), `SELECT canonical, sig_ed25519, sig_mldsa, key_id_ed25519, key_id_mldsa
	  FROM log_entry_versions WHERE entry_id = $1`, entryID).Scan(&canonical, &sigEd, &sigML, &keyEd, &keyML); err != nil {
		t.Fatal(err)
	}
	sig := signer.Signature{KeyIDEd25519: keyEd, Ed25519: sigEd, KeyIDMLDSA: keyML, MLDSA: sigML}
	if err := signer.VerifyBoth(signer.KeyRing(testSigner(t).PublicKeys()...), "entry", []byte(canonical), sig); err != nil {
		t.Fatalf("F5.5 entry signature: %v", err)
	}
	if n := w.h.count(`SELECT count(*) FROM audit_events WHERE subject_id = $1 AND action IN ('returned', 'verified', 'signed')`, entryID); n != 3 {
		t.Fatalf("audit: %d", n)
	}
	if n := w.h.count(`SELECT count(*) FROM notifications WHERE kind IN ('entry_submitted', 'entry_returned', 'entry_verified')`); n != 4 {
		t.Fatalf("notifications: %d", n)
	}
	book := w.nadia.do("GET", entries, nil)
	meta := book.body["meta"].(map[string]any)
	if meta["verifiedMinutes"] != float64(390) || meta["verified"] != float64(1) || meta["agreedMinutesPerWeek"] != float64(360) || meta["weekCount"] != float64(8) {
		t.Fatalf("totals: %v", meta)
	}
}

func TestLogbook_F5_6_EditingAVerifiedEntryCreatesANewVersion(t *testing.T) {
	w := newWorld(t)
	id := activeLogbook(t, w, w.nadia)
	entryID := data(w.nadia.do("POST", "/api/v1/student/agreements/"+id+"/entries", entryBody("2026-11-03", 360, true)))["id"].(string)
	w.owner.do("POST", "/api/v1/owner/entries/"+entryID+"/verify", nil)
	var hashBefore string
	_ = w.h.pool.QueryRow(context.Background(), `SELECT content_hash FROM log_entry_versions WHERE entry_id = $1 AND version_no = 1`, entryID).Scan(&hashBefore)

	edited := data(w.nadia.do("PATCH", "/api/v1/student/entries/"+entryID, entryBody("2026-11-03", 540, false)))
	versions := edited["versions"].([]any)
	if edited["status"] != "pending" || len(versions) != 2 ||
		versions[0].(map[string]any)["minutes"] != float64(540) || versions[0].(map[string]any)["status"] != "pending" ||
		versions[1].(map[string]any)["minutes"] != float64(360) || versions[1].(map[string]any)["status"] != "verified" {
		t.Fatalf("edit after verify: %v", edited)
	}
	var minutes int
	var hashAfter string
	_ = w.h.pool.QueryRow(context.Background(), `SELECT minutes, content_hash FROM log_entry_versions WHERE entry_id = $1 AND version_no = 1`, entryID).Scan(&minutes, &hashAfter)
	if minutes != 360 || hashAfter != hashBefore {
		t.Fatal("the verified version must never change")
	}
	if _, err := w.h.pool.Exec(context.Background(), `UPDATE log_entry_versions SET minutes = 999 WHERE entry_id = $1 AND version_no = 1`, entryID); err == nil {
		t.Fatal("the database must reject updates to verified versions")
	}
	if n := w.h.count(`SELECT count(*) FROM audit_events WHERE subject_id = $1 AND action = 'edited'`, entryID); n != 1 {
		t.Fatalf("edited audit: %d", n)
	}
	if res := w.nadia.do("PATCH", "/api/v1/student/entries/"+entryID, entryBody("2026-11-03", 600, false)); res.status != 409 {
		t.Fatalf("editing a pending entry: %d", res.status)
	}
}

func TestVerify_F5_7_CannotVerifyOwnEntry(t *testing.T) {
	w := newWorld(t)
	fajar := w.h.signedIn("both")
	id := activeLogbook(t, w, fajar)
	entryID := data(fajar.do("POST", "/api/v1/student/agreements/"+id+"/entries", entryBody("2026-11-03", 360, true)))["id"].(string)
	res := fajar.do("POST", "/api/v1/owner/entries/"+entryID+"/verify", nil)
	if res.status != 403 || errorCode(res) != "cannot_verify_own_entry" {
		t.Fatalf("verifying own entry: %d %v", res.status, res.body)
	}
	bulk := fajar.do("POST", "/api/v1/owner/entries/bulk-verify", map[string]any{"ids": []string{entryID}})
	if bulk.body["data"].([]any)[0].(map[string]any)["errorCode"] != "cannot_verify_own_entry" {
		t.Fatalf("bulk verify own entry: %v", bulk.body)
	}
	if res := fajar.do("POST", "/api/v1/owner/entries/"+entryID+"/return", map[string]any{"note": "Looks fine"}); errorCode(res) != "cannot_verify_own_entry" {
		t.Fatalf("returning own entry: %v", res.body)
	}
}

func TestLogbook_SPEC9_5_StudentsCannotReadOthersEntries(t *testing.T) {
	w := newWorld(t)
	id := activeLogbook(t, w, w.nadia)
	entryID := data(w.nadia.do("POST", "/api/v1/student/agreements/"+id+"/entries", entryBody("2026-11-03", 360, true)))["id"].(string)
	other := w.h.signedIn("both")
	for _, path := range []string{"/api/v1/entries/" + entryID, "/api/v1/agreements/" + id, "/api/v1/student/agreements/" + id + "/entries"} {
		if res := other.do("GET", path, nil); res.status != 404 {
			t.Errorf("%s: %d", path, res.status)
		}
	}
	if res := other.do("PATCH", "/api/v1/student/entries/"+entryID, entryBody("2026-11-03", 30, true)); res.status != 404 {
		t.Errorf("editing someone else's entry: %d", res.status)
	}
	if res := w.owner.do("GET", "/api/v1/entries/"+entryID, nil); res.status != 200 {
		t.Errorf("project owner reads the entry: %d", res.status)
	}
	bulk := w.owner.do("POST", "/api/v1/owner/entries/bulk-verify", map[string]any{"ids": []string{entryID, "nope"}})
	results := bulk.body["data"].([]any)
	if results[0].(map[string]any)["ok"] != true || results[1].(map[string]any)["errorCode"] != "not_found" {
		t.Fatalf("bulk verify: %v", bulk.body)
	}
}
