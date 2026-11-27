//go:build integration

package main

import (
	"bytes"
	"context"
	"testing"
	"time"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/signer"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/testsupport/pgtest"
)

func testSigner(t *testing.T) *signer.Signer {
	t.Helper()
	s, err := signer.New(bytes.Repeat([]byte{1}, 32), bytes.Repeat([]byte{2}, 32))
	if err != nil {
		t.Fatal(err)
	}
	return s
}

func TestSeed_IsRepeatableWithReset(t *testing.T) {
	pool, _ := pgtest.NewDatabase(t)
	ctx := context.Background()
	anchor := time.Date(2026, 12, 16, 0, 0, 0, 0, time.UTC)
	if err := Seed(ctx, pool, anchor, false, testSigner(t), "http://web.test"); err != nil {
		t.Fatal(err)
	}
	if err := Seed(ctx, pool, anchor, false, testSigner(t), "http://web.test"); err == nil {
		t.Fatal("seeding twice without -reset should refuse")
	}
	if err := Seed(ctx, pool, anchor, true, testSigner(t), "http://web.test"); err != nil {
		t.Fatal(err)
	}
	checks := map[string]int{
		`SELECT count(*) FROM users`:        9,
		`SELECT count(*) FROM signing_keys`: 2,
		`SELECT count(*) FROM projects WHERE owner_id = '019a0000-0000-7000-8000-000000000002'`:                                                                                       4,
		`SELECT count(*) FROM applications WHERE status = 'submitted'`:                                                                                                                3,
		`SELECT count(*) FROM needs WHERE status = 'open' AND type = 'assistant' AND apply_by >= '2026-12-16'`:                                                                        3,
		`SELECT count(*) FROM agreements WHERE code = 'PH-AGR-0012' AND status = 'active' AND active_version_no = 2`:                                                                  1,
		`SELECT count(*) FROM agreement_versions WHERE version_no = 1 AND status = 'change_requested' AND hours_per_week = 8 AND change_note = 'Lowered so it fits around midterms.'`: 1,
		`SELECT count(*) FROM agreement_versions WHERE version_no = 2 AND status = 'approved' AND hours_per_week = 6 AND sig_mldsa IS NOT NULL`:                                       1,
		`SELECT count(*) FROM agreement_versions WHERE start_date = '2026-10-26' AND end_date = '2026-12-20'`:                                                                         2,
		`SELECT count(*) FROM log_entries WHERE status = 'verified'`:                                                                                                                  6,
		`SELECT count(*) FROM log_entries WHERE status = 'returned' AND week_no = 7`:                                                                                                  1,
		`SELECT count(*) FROM log_entries WHERE status = 'pending' AND week_no = 8`:                                                                                                   1,
		`SELECT count(*) FROM log_entry_versions WHERE return_note = 'Please attach the cleaned CSV.'`:                                                                                1,
		`SELECT count(*) FROM portfolio_links WHERE slug = 'nadia-putri-7f3k9q' AND status = 'active'`:                                                                                1,
		`SELECT count(*) FROM portfolio_public_entries`:                                                                                                                               6,
		`SELECT count(*) FROM portfolio_snapshots WHERE entry_count = 6 AND total_minutes = 2160`:                                                                                     1,
	}
	for sql, want := range checks {
		var got int
		if err := pool.QueryRow(ctx, sql).Scan(&got); err != nil || got != want {
			t.Errorf("%s: got %d, want %d (%v)", sql, got, want, err)
		}
	}
}
