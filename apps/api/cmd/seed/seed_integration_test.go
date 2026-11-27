//go:build integration

package main

import (
	"context"
	"testing"
	"time"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/testsupport/pgtest"
)

func TestSeed_IsRepeatableWithReset(t *testing.T) {
	pool, _ := pgtest.NewDatabase(t)
	ctx := context.Background()
	anchor := time.Date(2026, 12, 16, 0, 0, 0, 0, time.UTC)
	if err := Seed(ctx, pool, anchor, false); err != nil {
		t.Fatal(err)
	}
	if err := Seed(ctx, pool, anchor, false); err == nil {
		t.Fatal("seeding twice without -reset should refuse")
	}
	if _, err := pool.Exec(ctx, `INSERT INTO signing_keys (key_id, algorithm, public_key, fingerprint) VALUES ('k', 'ed25519', '\x01', 'AA')`); err != nil {
		t.Fatal(err)
	}
	if err := Seed(ctx, pool, anchor, true); err != nil {
		t.Fatal(err)
	}
	checks := map[string]int{
		`SELECT count(*) FROM users`:        9,
		`SELECT count(*) FROM signing_keys`: 1,
		`SELECT count(*) FROM projects WHERE owner_id = '019a0000-0000-7000-8000-000000000002'`:                4,
		`SELECT count(*) FROM applications WHERE status = 'submitted'`:                                         3,
		`SELECT count(*) FROM agreements WHERE code = 'PH-AGR-0012' AND status = 'draft'`:                      1,
		`SELECT count(*) FROM agreement_versions WHERE start_date = '2026-10-26' AND end_date = '2026-12-20'`:  1,
		`SELECT count(*) FROM needs WHERE status = 'open' AND type = 'assistant' AND apply_by >= '2026-12-16'`: 3,
	}
	for sql, want := range checks {
		var got int
		if err := pool.QueryRow(ctx, sql).Scan(&got); err != nil || got != want {
			t.Errorf("%s: got %d, want %d (%v)", sql, got, want, err)
		}
	}
}
