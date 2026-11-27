//go:build integration

package http

import (
	"bytes"
	"context"
	"fmt"
	"strings"
	"testing"
)

func signedPortfolio(t *testing.T) (*world, []string, string) {
	t.Helper()
	w := newWorld(t)
	agreement := activeLogbook(t, w, w.nadia)
	ids := []string{}
	for week := 1; week <= 3; week++ {
		body := entryBody(fmt.Sprintf("2026-11-%02d", 3+7*(week-1)), 360, true)
		id := data(w.nadia.do("POST", "/api/v1/student/agreements/"+agreement+"/entries", body))["id"].(string)
		w.owner.do("POST", "/api/v1/owner/entries/"+id+"/verify", nil)
		ids = append(ids, id)
	}
	if res := w.nadia.do("POST", "/api/v1/student/portfolio/sign", nil); errorCode(res) != "portfolio_empty" {
		t.Fatalf("signing with no public entries: %v", res.body)
	}
	set := w.nadia.do("PUT", "/api/v1/student/portfolio/public-entries", map[string]any{"entryIds": ids})
	if set.status != 200 || data(set)["signatureStatus"] != "never_signed" {
		t.Fatalf("public entries: %d %v", set.status, set.body)
	}
	signed := data(w.nadia.do("POST", "/api/v1/student/portfolio/sign", nil))
	link := signed["link"].(map[string]any)
	if signed["signatureStatus"] != "up_to_date" || link["status"] != "active" || signed["coverage"].(map[string]any)["entries"] != float64(3) {
		t.Fatalf("sign: %v", signed)
	}
	return w, ids, link["slug"].(string)
}

func verify(t *testing.T, w *world, slug string) map[string]any {
	t.Helper()
	res := w.h.browser().do("GET", "/api/v1/public/verify/"+slug, nil)
	if res.status != 200 {
		t.Fatalf("verify: %d %v", res.status, res.body)
	}
	return data(res)
}

func TestPortfolio_F6_AC1_ValidRecordWithThreePassedChecks(t *testing.T) {
	w, _, slug := signedPortfolio(t)
	if !strings.HasPrefix(slug, "nadia-putri-") || len(slug) != len("nadia-putri-")+6 {
		t.Fatalf("slug: %s", slug)
	}
	v := verify(t, w, slug)
	checks := v["checks"].([]any)
	if v["status"] != "valid" || v["headline"] != "This record is genuine" || len(checks) != 3 {
		t.Fatalf("valid: %v", v)
	}
	for _, c := range checks {
		if c.(map[string]any)["result"] != "pass" {
			t.Fatalf("check: %v", c)
		}
	}
	tech := v["technical"].(map[string]any)
	if tech["recordHash"] != tech["currentHash"] || len(tech["keys"].([]any)) != 2 {
		t.Fatalf("technical: %v", tech)
	}
	summary := v["summary"].(map[string]any)
	if summary["totals"].(map[string]any)["minutes"] != float64(1080) || summary["student"].(map[string]any)["initials"] != "NP" {
		t.Fatalf("summary: %v", summary)
	}
	pub := data(w.h.browser().do("GET", "/api/v1/public/portfolios/"+slug, nil))
	project := pub["projects"].([]any)[0].(map[string]any)
	if pub["status"] != "valid" || len(project["entries"].([]any)) != 3 || project["owner"].(map[string]any)["name"] != "Dr. Rina Kartika" {
		t.Fatalf("public portfolio: %v", pub)
	}
	if strings.Contains(fmt.Sprint(pub), "@") || strings.Contains(fmt.Sprint(v), "@") {
		t.Fatal("F6.1 no email may appear publicly")
	}
	resp := w.h.browser()
	status, header := resp.raw("/api/v1/public/portfolios/" + slug + "/qr.svg")
	if status != 200 || header.Get("Content-Type") != "image/svg+xml" {
		t.Fatalf("public QR: %d", status)
	}
	if status, header := w.nadia.raw("/api/v1/student/portfolio/qr.png?size=256"); status != 200 || header.Get("Content-Type") != "image/png" {
		t.Fatalf("student QR PNG: %d", status)
	}
}

func TestVerify_SPEC9_5_1_EditedEntryShowsChangedWithDiff(t *testing.T) {
	w, ids, slug := signedPortfolio(t)
	w.nadia.do("PATCH", "/api/v1/student/entries/"+ids[1], entryBody("2026-11-10", 540, false))
	if m := data(w.nadia.do("GET", "/api/v1/student/portfolio", nil)); m["signatureStatus"] != "needs_resign" {
		t.Fatalf("manager after edit: %v", m["signatureStatus"])
	}
	v := verify(t, w, slug)
	diff := v["diff"].([]any)
	if v["status"] != "changed" || len(diff) != 1 {
		t.Fatalf("changed: %v", v)
	}
	d := diff[0].(map[string]any)
	if d["label"] != "Hours" || d["before"] != "6 h" || d["after"] != "9 h" ||
		d["context"] != "Mapping student commuting patterns in Greater Jakarta · Week 2 · 9 to 15 Nov" {
		t.Fatalf("diff: %v", d)
	}
	checks := v["checks"].([]any)
	if checks[0].(map[string]any)["result"] != "fail" || checks[1].(map[string]any)["title"] != "Changed after signing" {
		t.Fatalf("checks: %v", checks)
	}
	if res := w.nadia.do("POST", "/api/v1/student/portfolio/sign", nil); errorCode(res) != "portfolio_has_unverified_entries" {
		t.Fatalf("F6.4 re-sign with a pending entry: %v", res.body)
	}
	w.owner.do("POST", "/api/v1/owner/entries/"+ids[1]+"/verify", nil)
	resigned := data(w.nadia.do("POST", "/api/v1/student/portfolio/sign", nil))
	if resigned["link"].(map[string]any)["slug"] != slug {
		t.Fatal("F6.3 re-signing keeps the same link")
	}
	if v := verify(t, w, slug); v["status"] != "valid" {
		t.Fatalf("after re-sign: %v", v["status"])
	}
}

func TestVerify_SPEC9_5_2_TamperedSnapshotIsInvalid(t *testing.T) {
	w, _, slug := signedPortfolio(t)
	w.h.exec(`UPDATE portfolio_snapshots SET canonical = replace(canonical, '"minutes":360', '"minutes":420')`)
	v := verify(t, w, slug)
	if v["status"] != "invalid_signature" || v["headline"] != "This record's signature does not match" || v["diff"] != nil {
		t.Fatalf("tampered: %v", v)
	}
}

func TestVerify_SPEC9_5_3_BothSignaturesMustHold(t *testing.T) {
	for _, column := range []string{"sig_ed25519", "sig_mldsa"} {
		t.Run(column, func(t *testing.T) {
			w, _, slug := signedPortfolio(t)
			other, err := testSigner(t).Sign("portfolio", []byte(`{"kind":"portfolio","v":1}`))
			if err != nil {
				t.Fatal(err)
			}
			replacement := other.Ed25519
			if column == "sig_mldsa" {
				replacement = other.MLDSA
			}
			var before []byte
			_ = w.h.pool.QueryRow(context.Background(), `SELECT `+column+` FROM portfolio_snapshots`).Scan(&before)
			if bytes.Equal(before, replacement) {
				t.Fatal("replacement must differ")
			}
			w.h.exec(`UPDATE portfolio_snapshots SET `+column+` = $1`, replacement)
			if v := verify(t, w, slug); v["status"] == "valid" {
				t.Fatalf("one valid algorithm alone was accepted: %v", v["status"])
			}
		})
	}
}

func TestVerify_SPEC9_5_6_RevokedLinkNeverReturnsEntries(t *testing.T) {
	w, _, slug := signedPortfolio(t)
	revoked := data(w.nadia.do("POST", "/api/v1/student/portfolio/revoke", nil))
	if revoked["signatureStatus"] != "revoked" {
		t.Fatalf("revoke: %v", revoked)
	}
	v := verify(t, w, slug)
	if v["status"] != "revoked" || v["headline"] != "This link was revoked by the student" || v["summary"] != nil || v["diff"] != nil {
		t.Fatalf("revoked verify: %v", v)
	}
	pub := data(w.h.browser().do("GET", "/api/v1/public/portfolios/"+slug, nil))
	if pub["status"] != "revoked" || len(pub["projects"].([]any)) != 0 {
		t.Fatalf("revoked portfolio: %v", pub)
	}
	if status, _ := w.h.browser().raw("/api/v1/public/portfolios/" + slug + "/qr.svg"); status != 404 {
		t.Fatalf("QR of a revoked link: %d", status)
	}
	if res := w.nadia.do("POST", "/api/v1/student/portfolio/revoke", nil); res.status != 409 {
		t.Fatalf("revoking twice: %d", res.status)
	}
	again := data(w.nadia.do("POST", "/api/v1/student/portfolio/sign", nil))
	if again["link"].(map[string]any)["slug"] == slug {
		t.Fatal("F6.8 signing after revoking issues a new slug")
	}
}

func TestPortfolio_F6_1_OnlyOwnVerifiedEntriesAndPrivacy(t *testing.T) {
	w, ids, _ := signedPortfolio(t)
	agreementEntries := w.nadia.do("GET", "/api/v1/student/portfolio", nil)
	if len(data(agreementEntries)["entries"].([]any)) != 3 {
		t.Fatalf("manager entries: %v", agreementEntries.body)
	}
	w.nadia.do("PATCH", "/api/v1/student/entries/"+ids[0], entryBody("2026-11-03", 390, false))
	if res := w.nadia.do("PUT", "/api/v1/student/portfolio/public-entries", map[string]any{"entryIds": ids}); fieldErrors(res)["entryIds"] == nil {
		t.Fatalf("a pending entry made public: %v", res.body)
	}
	stranger := w.h.signedIn("both")
	if res := stranger.do("PUT", "/api/v1/student/portfolio/public-entries", map[string]any{"entryIds": ids[1:]}); fieldErrors(res)["entryIds"] == nil {
		t.Fatalf("someone else's entries: %v", res.body)
	}
	w.h.exec(`UPDATE users SET portfolio_mode = 'never' WHERE id = $1`, nadiaID)
	if res := w.nadia.do("POST", "/api/v1/student/portfolio/sign", nil); res.status != 403 || errorCode(res) != "portfolio_mode_never" {
		t.Fatalf("never public: %d %v", res.status, res.body)
	}
	if res := w.h.browser().do("GET", "/api/v1/public/verify/no-such-link", nil); res.status != 404 {
		t.Fatalf("unknown slug: %d", res.status)
	}
}
