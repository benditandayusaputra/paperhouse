//go:build integration

package http

import (
	"strings"
	"testing"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/config"
)

func fundsGoal(t *testing.T, w *world) (string, string) {
	t.Helper()
	need := data(w.owner.do("POST", "/api/v1/owner/projects/"+w.project+"/needs", map[string]any{
		"type": "funds", "title": "Field transport", "fundsTarget": 1_000_000,
	}))["id"].(string)
	res := w.owner.do("POST", "/api/v1/owner/projects/"+w.project+"/funding-goals", map[string]any{
		"needId": need, "title": "Transport for interviews", "purpose": "Bus fares to Bekasi and Depok.",
		"targetAmount": 1_000_000, "openUntil": "2026-12-31",
	})
	if res.status != 201 || data(res)["simulation"] != true || data(res)["percent"] != float64(0) {
		t.Fatalf("create goal: %d %v", res.status, res.body)
	}
	return need, data(res)["id"].(string)
}

func pledge(amount int, name string) map[string]any {
	return map[string]any{"amount": amount, "displayName": name, "anonymous": name == "", "supporterType": "alumni", "acknowledgeSimulation": true}
}

func TestFunding_F9_PledgesUpdateProgressAndAreLabelledSimulation(t *testing.T) {
	w := newWorld(t)
	need, goal := fundsGoal(t, w)

	if dup := w.owner.do("POST", "/api/v1/owner/projects/"+w.project+"/funding-goals", map[string]any{
		"needId": need, "title": "Second goal", "targetAmount": 50_000, "openUntil": "2026-12-31",
	}); dup.status != 422 || fieldErrors(dup)["needId"] == nil {
		t.Fatalf("second goal on one need: %d %v", dup.status, dup.body)
	}

	visitor := w.h.browser()
	visitor.primeCSRF()
	if res := visitor.do("POST", "/api/v1/public/funding-goals/"+goal+"/pledges", map[string]any{
		"amount": 100_000, "displayName": "Alumni", "supporterType": "alumni", "acknowledgeSimulation": false,
	}); res.status != 422 || errorCode(res) != "simulation_not_acknowledged" {
		t.Fatalf("unacknowledged: %d %v", res.status, res.body)
	}
	first := visitor.do("POST", "/api/v1/public/funding-goals/"+goal+"/pledges", pledge(250_000, "Alumni IS 2019"))
	second := visitor.do("POST", "/api/v1/public/funding-goals/"+goal+"/pledges", pledge(1_000_000, ""))
	g := data(second)
	if first.status != 201 || second.status != 201 || g["pledged"] != float64(1_250_000) || g["percent"] != float64(125) ||
		g["remaining"] != float64(0) || g["supporters"] != float64(2) || g["simulation"] != true {
		t.Fatalf("progress: %d %d %v", first.status, second.status, second.body)
	}
	if n := w.h.count(`SELECT count(*) FROM pledges WHERE simulated`); n != 2 {
		t.Fatalf("simulated pledges: %d", n)
	}
	if _, err := w.h.pool.Exec(t.Context(), `INSERT INTO pledges (id, goal_id, amount, display_name, supporter_type, simulated) VALUES (gen_random_uuid(), $1, 10000, 'x', 'other', false)`, goal); err == nil || !strings.Contains(err.Error(), "check") {
		t.Fatalf("database accepted a non-simulated pledge: %v", err)
	}

	pledges := w.owner.do("GET", "/api/v1/owner/funding-goals/"+goal+"/pledges", nil)
	items := list(pledges)
	if len(items) != 2 || items[0].(map[string]any)["displayName"] != "Anonymous" || items[0].(map[string]any)["simulation"] != true {
		t.Fatalf("supporters: %v", pledges.body)
	}
	if n := w.h.count(`SELECT count(*) FROM audit_events WHERE action = 'pledge_simulated'`); n != 2 {
		t.Fatalf("pledge audit events: %d", n)
	}
	if n := w.h.count(`SELECT count(*) FROM notifications WHERE kind = 'pledge_received' AND user_id = $1`, rinaID); n != 2 {
		t.Fatalf("owner notifications: %d", n)
	}
	if res := w.nadia.do("GET", "/api/v1/owner/funding-goals/"+goal+"/pledges", nil); res.status != 403 {
		t.Fatalf("student reads supporters: %d", res.status)
	}

	closed := w.owner.do("PATCH", "/api/v1/owner/funding-goals/"+goal, map[string]any{
		"title": "Transport for interviews", "purpose": "", "targetAmount": 1_000_000, "openUntil": "2026-12-31", "status": "closed",
	})
	if closed.status != 200 || data(closed)["status"] != "closed" {
		t.Fatalf("close: %d %v", closed.status, closed.body)
	}
	if res := visitor.do("POST", "/api/v1/public/funding-goals/"+goal+"/pledges", pledge(50_000, "Late")); res.status != 409 {
		t.Fatalf("pledge on a closed goal: %d %v", res.status, res.body)
	}
	edited := w.owner.do("PATCH", "/api/v1/owner/funding-goals/"+goal, map[string]any{
		"title": "Transport for interviews, renamed", "purpose": "", "targetAmount": 1_000_000, "openUntil": "2026-12-31",
	})
	if edited.status != 200 || data(edited)["status"] != "closed" {
		t.Fatalf("editing a closed goal must keep it closed: %d %v", edited.status, edited.body)
	}
	reopened := w.owner.do("PATCH", "/api/v1/owner/funding-goals/"+goal, map[string]any{
		"title": "Transport for interviews", "purpose": "", "targetAmount": 1_000_000, "openUntil": "2026-12-31", "status": "open",
	})
	if reopened.status != 200 || data(reopened)["status"] != "open" {
		t.Fatalf("reopen: %d %v", reopened.status, reopened.body)
	}
	if pub := visitor.do("GET", "/api/v1/public/funding-goals/"+goal, nil); pub.status != 200 || data(pub)["supporters"] != float64(2) {
		t.Fatalf("public goal: %d %v", pub.status, pub.body)
	}
}

func TestFeatures_FlagsOffReturnFeatureDisabled(t *testing.T) {
	h := newHarnessWith(t, config.Features{})
	owner := h.signedIn("owner")
	anonymous := h.browser()
	anonymous.primeCSRF()
	checks := []response{
		owner.do("GET", "/api/v1/owner/projects/019a0000-0000-7000-8001-000000000101/funding-goals", nil),
		anonymous.do("POST", "/api/v1/public/funding-goals/019a0000-0000-7000-8001-000000000101/pledges", pledge(10_000, "x")),
	}
	for i, res := range checks {
		if res.status != 403 || errorCode(res) != "feature_disabled" {
			t.Fatalf("check %d: %d %v", i, res.status, res.body)
		}
	}
}
