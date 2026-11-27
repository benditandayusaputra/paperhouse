//go:build integration

package postgres_test

import (
	"context"
	"errors"
	"testing"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/repository/postgres"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/testsupport/pgtest"
)

func insertAuditEvent(t *testing.T, q postgres.Querier) int64 {
	t.Helper()
	var id int64
	err := q.QueryRow(context.Background(),
		`INSERT INTO audit_events (actor_label, action, subject_type, subject_id, subject_label)
		 VALUES ($1, $2, $3, $4, $5) RETURNING id`,
		"System", "sign_in", "user", "u-1", "Nadia Putri").Scan(&id)
	if err != nil {
		t.Fatalf("insert audit event: %v", err)
	}
	return id
}

func TestAuditEvents_F11_3_AppendOnlyBlocksUpdate(t *testing.T) {
	pool, _ := pgtest.NewDatabase(t)
	id := insertAuditEvent(t, pool)
	_, err := pool.Exec(context.Background(), `UPDATE audit_events SET actor_label = $1 WHERE id = $2`, "Someone else", id)
	if err == nil {
		t.Fatal("expected the append-only trigger to reject UPDATE")
	}
}

func TestAuditEvents_F11_3_AppendOnlyBlocksDelete(t *testing.T) {
	pool, _ := pgtest.NewDatabase(t)
	id := insertAuditEvent(t, pool)
	if _, err := pool.Exec(context.Background(), `DELETE FROM audit_events WHERE id = $1`, id); err == nil {
		t.Fatal("expected the append-only trigger to reject DELETE")
	}
}

func TestTxManager_RollsBackOnError(t *testing.T) {
	pool, _ := pgtest.NewDatabase(t)
	txm := postgres.NewTxManager(pool)
	boom := errors.New("boom")
	err := txm.WithinTx(context.Background(), func(ctx context.Context) error {
		insertAuditEvent(t, postgres.Conn(ctx, pool))
		return boom
	})
	if !errors.Is(err, boom) {
		t.Fatalf("got %v", err)
	}
	var n int
	if err := pool.QueryRow(context.Background(), `SELECT count(*) FROM audit_events`).Scan(&n); err != nil || n != 0 {
		t.Fatalf("count %d, err %v", n, err)
	}
}

func TestTxManager_CommitsOnSuccess(t *testing.T) {
	pool, _ := pgtest.NewDatabase(t)
	err := postgres.NewTxManager(pool).WithinTx(context.Background(), func(ctx context.Context) error {
		insertAuditEvent(t, postgres.Conn(ctx, pool))
		return nil
	})
	var n int
	if scanErr := pool.QueryRow(context.Background(), `SELECT count(*) FROM audit_events`).Scan(&n); err != nil || scanErr != nil || n != 1 {
		t.Fatalf("count %d, err %v %v", n, err, scanErr)
	}
}

func TestMigrations_DownThenUp(t *testing.T) {
	_, dbURL := pgtest.NewDatabase(t)
	if err := postgres.MigrateDown(dbURL); err != nil {
		t.Fatalf("down: %v", err)
	}
	if err := postgres.MigrateUp(dbURL); err != nil {
		t.Fatalf("up again: %v", err)
	}
}
