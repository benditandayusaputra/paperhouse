//go:build integration

package postgres_test

import (
	"context"
	"testing"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/repository/postgres"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/testsupport/pgtest"
)

func TestSigningKeys_EnsureIsIdempotent(t *testing.T) {
	pool, _ := pgtest.NewDatabase(t)
	repo := postgres.NewSigningKeys(pool)
	keys := []domain.SigningKey{
		{KeyID: "aaaaaaaaaaaaaaaa", Algorithm: "ed25519", PublicKey: []byte{1, 2}, Fingerprint: "AA:BB"},
		{KeyID: "bbbbbbbbbbbbbbbb", Algorithm: "ml-dsa-65", PublicKey: []byte{3, 4}, Fingerprint: "CC:DD"},
	}
	ctx := context.Background()
	for range 2 {
		if err := repo.EnsureKeys(ctx, keys); err != nil {
			t.Fatal(err)
		}
	}
	got, err := repo.ListKeys(ctx)
	if err != nil || len(got) != 2 || got[0].Algorithm != "ed25519" || got[1].PublicKey[1] != 4 {
		t.Fatalf("got %+v, %v", got, err)
	}
}
