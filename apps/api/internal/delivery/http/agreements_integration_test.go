//go:build integration

package http

import (
	"context"
	"testing"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/signer"
)

func acceptedAgreement(t *testing.T) (*world, string) {
	t.Helper()
	w := newWorld(t)
	appID := data(w.nadia.do("POST", "/api/v1/needs/"+w.need+"/applications", application()))["id"].(string)
	res := w.owner.do("POST", "/api/v1/owner/applications/"+appID+"/decision", map[string]any{"action": "accept"})
	return w, data(res)["agreementId"].(string)
}

func draftBody(hours int) map[string]any {
	return map[string]any{
		"roles": []map[string]any{
			{"role": "visualization", "degree": "supporting"},
			{"role": "investigation", "degree": "lead"},
			{"role": "data_curation", "degree": "equal"},
		},
		"hoursPerWeek": hours, "startDate": "2026-12-01", "endDate": "2027-01-25",
		"recognition": map[string]any{"acknowledgement": true, "coauthorCondition": "if the data chapter is published"},
	}
}

func versionNo(n int) map[string]any { return map[string]any{"version": n} }

func TestAgreements_F4_FullLoopWithChangeRequest(t *testing.T) {
	w, id := acceptedAgreement(t)
	path := "/api/v1/agreements/" + id
	draft := data(w.owner.do("GET", path, nil))
	if draft["code"] != "PH-AGR-0001" || draft["status"] != "draft" || draft["pendingVersionNo"] != float64(1) {
		t.Fatalf("new agreement: %v", draft)
	}
	if res := w.nadia.do("GET", path, nil); res.status != 200 {
		t.Fatalf("student reads own agreement: %d", res.status)
	}
	saved := data(w.owner.do("PUT", "/api/v1/owner/agreements/"+id+"/draft", draftBody(8)))
	v1 := saved["versions"].([]any)[0].(map[string]any)
	roles := v1["roles"].([]any)
	if v1["hoursPerWeek"] != float64(8) || roles[0].(map[string]any)["role"] != "data_curation" || v1["weekCount"] != float64(8) {
		t.Fatalf("draft saved: %v", v1)
	}
	if res := w.nadia.do("POST", "/api/v1/student/agreements/"+id+"/approve", versionNo(1)); res.status != 409 {
		t.Fatalf("approving an unsent draft: %d %v", res.status, res.body)
	}
	sent := data(w.owner.do("POST", "/api/v1/owner/agreements/"+id+"/send", versionNo(1)))
	if sent["status"] != "awaiting_student" || sent["versions"].([]any)[0].(map[string]any)["ownerApprovedAt"] == nil {
		t.Fatalf("send: %v", sent)
	}
	if res := w.owner.do("PUT", "/api/v1/owner/agreements/"+id+"/draft", draftBody(6)); res.status != 409 {
		t.Fatalf("editing while the student reviews: %d", res.status)
	}
	if res := w.nadia.do("POST", "/api/v1/student/agreements/"+id+"/request-change", map[string]any{"version": 1, "note": "Short"}); fieldErrors(res)["note"] == nil {
		t.Fatalf("short note: %v", res.body)
	}
	changed := data(w.nadia.do("POST", "/api/v1/student/agreements/"+id+"/request-change", map[string]any{"version": 1, "note": "Lowered so it fits around midterms."}))
	if changed["status"] != "change_requested" {
		t.Fatalf("request change: %v", changed)
	}
	v2 := data(w.owner.do("PUT", "/api/v1/owner/agreements/"+id+"/draft", draftBody(6)))
	if len(v2["versions"].([]any)) != 2 || v2["pendingVersionNo"] != float64(2) {
		t.Fatalf("drafting v2 after a change request: %v", v2)
	}
	changes := v2["latestChanges"].([]any)
	if len(changes) != 1 || changes[0].(map[string]any)["before"] != "8 h/week" || changes[0].(map[string]any)["after"] != "6 h/week" {
		t.Fatalf("what changed: %v", changes)
	}
	w.owner.do("POST", "/api/v1/owner/agreements/"+id+"/send", versionNo(2))
	if res := w.nadia.do("POST", "/api/v1/student/agreements/"+id+"/approve", versionNo(1)); errorCode(res) != "version_conflict" {
		t.Fatalf("approving an old version: %d %v", res.status, res.body)
	}
	active := data(w.nadia.do("POST", "/api/v1/student/agreements/"+id+"/approve", versionNo(2)))
	if active["status"] != "active" || active["activeVersionNo"] != float64(2) || active["pendingVersionNo"] != nil || active["firstLogDue"] != "2026-12-04" {
		t.Fatalf("approve: %v", active)
	}

	var canonical, hash, keyEd, keyML string
	var sigEd, sigML []byte
	err := w.h.pool.QueryRow(context.Background(), `
SELECT canonical, content_hash, sig_ed25519, sig_mldsa, key_id_ed25519, key_id_mldsa
FROM agreement_versions WHERE agreement_id = $1 AND version_no = 2`, id).Scan(&canonical, &hash, &sigEd, &sigML, &keyEd, &keyML)
	if err != nil {
		t.Fatal(err)
	}
	s := testSigner(t)
	sig := signer.Signature{KeyIDEd25519: keyEd, Ed25519: sigEd, KeyIDMLDSA: keyML, MLDSA: sigML}
	if err := signer.VerifyBoth(signer.KeyRing(s.PublicKeys()...), "agreement", []byte(canonical), sig); err != nil {
		t.Fatalf("F4.6 stored signature does not verify: %v\n%s", err, canonical)
	}
	if n := w.h.count(`SELECT count(*) FROM audit_events WHERE subject_id = $1 AND action IN ('approved', 'signed', 'change_requested')`, id); n != 3 {
		t.Fatalf("audit events: %d", n)
	}
	if n := w.h.count(`SELECT count(*) FROM notifications WHERE kind IN ('agreement_ready', 'agreement_change_requested', 'agreement_approved')`); n != 4 {
		t.Fatalf("notifications: %d", n)
	}
}

func TestAgreements_F4_4_ActiveVersionStaysInForceWhileNextIsPending(t *testing.T) {
	w, id := acceptedAgreement(t)
	w.owner.do("PUT", "/api/v1/owner/agreements/"+id+"/draft", draftBody(8))
	w.owner.do("POST", "/api/v1/owner/agreements/"+id+"/send", versionNo(1))
	w.nadia.do("POST", "/api/v1/student/agreements/"+id+"/approve", versionNo(1))

	w.owner.do("PUT", "/api/v1/owner/agreements/"+id+"/draft", draftBody(6))
	pending := data(w.owner.do("POST", "/api/v1/owner/agreements/"+id+"/send", versionNo(2)))
	activeVersion := pending["activeVersion"].(map[string]any)
	if pending["status"] != "active" || pending["activeVersionNo"] != float64(1) || pending["pendingVersionNo"] != float64(2) || activeVersion["hoursPerWeek"] != float64(8) {
		t.Fatalf("v1 must stay in force while v2 is pending: %v", pending)
	}
	studentView := data(w.nadia.do("GET", "/api/v1/agreements/"+id, nil))
	if len(studentView["versions"].([]any)) != 2 {
		t.Fatal("both sides see v1 and v2 in history")
	}
	done := data(w.nadia.do("POST", "/api/v1/student/agreements/"+id+"/approve", versionNo(2)))
	versions := done["versions"].([]any)
	if done["activeVersionNo"] != float64(2) || versions[1].(map[string]any)["status"] != "superseded" {
		t.Fatalf("after approving v2: %v", done)
	}
}

func TestAgreements_OnlyPartiesAndRightRoles(t *testing.T) {
	w, id := acceptedAgreement(t)
	stranger := w.h.signedIn("both")
	if res := stranger.do("GET", "/api/v1/agreements/"+id, nil); res.status != 404 {
		t.Fatalf("stranger: %d", res.status)
	}
	if res := stranger.do("PUT", "/api/v1/owner/agreements/"+id+"/draft", draftBody(6)); res.status != 404 {
		t.Fatalf("other owner editing: %d", res.status)
	}
	if res := w.nadia.do("PUT", "/api/v1/owner/agreements/"+id+"/draft", draftBody(6)); res.status != 403 {
		t.Fatalf("student editing the draft: %d", res.status)
	}
	if list := w.nadia.do("GET", "/api/v1/agreements?as=student", nil); len(list.body["data"].([]any)) != 1 {
		t.Fatalf("student list: %v", list.body)
	}
	if res := w.nadia.do("GET", "/api/v1/agreements?as=owner", nil); res.status != 403 {
		t.Fatalf("student listing as owner: %d", res.status)
	}
	bad := draftBody(41)
	bad["roles"] = []map[string]any{}
	if res := w.owner.do("PUT", "/api/v1/owner/agreements/"+id+"/draft", bad); fieldErrors(res)["roles"] == nil || fieldErrors(res)["hoursPerWeek"] == nil {
		t.Fatalf("validation: %v", res.body)
	}
}
