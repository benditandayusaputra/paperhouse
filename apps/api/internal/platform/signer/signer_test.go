package signer

import (
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"regexp"
	"testing"
)

func testSigner(t *testing.T, fill byte) *Signer {
	t.Helper()
	s, err := New(bytes.Repeat([]byte{fill}, SeedSize), bytes.Repeat([]byte{fill + 1}, SeedSize))
	if err != nil {
		t.Fatal(err)
	}
	return s
}

var payload = []byte(`{"kind":"portfolio","v":1}`)

func TestSigner_SignAndVerifyBoth(t *testing.T) {
	s := testSigner(t, 1)
	sig, err := s.Sign("portfolio", payload)
	if err != nil {
		t.Fatal(err)
	}
	if err := VerifyBoth(KeyRing(s.PublicKeys()...), "portfolio", payload, sig); err != nil {
		t.Fatalf("valid signature rejected: %v", err)
	}
}

func TestSigner_AlteredByteFails(t *testing.T) {
	s := testSigner(t, 1)
	sig, _ := s.Sign("portfolio", payload)
	altered := bytes.Clone(payload)
	altered[len(altered)-2] = '2'
	if err := VerifyBoth(KeyRing(s.PublicKeys()...), "portfolio", altered, sig); !errors.Is(err, ErrInvalid) {
		t.Fatalf("got %v", err)
	}
}

func TestSigner_SPEC9_5_OnlyOneValidAlgorithmFails(t *testing.T) {
	s := testSigner(t, 1)
	ring := KeyRing(s.PublicKeys()...)
	sig, _ := s.Sign("portfolio", payload)
	other, _ := s.Sign("portfolio", []byte(`{"kind":"portfolio","v":2}`))

	edSwapped := sig
	edSwapped.Ed25519 = other.Ed25519
	if err := VerifyBoth(ring, "portfolio", payload, edSwapped); !errors.Is(err, ErrInvalid) {
		t.Fatalf("Ed25519 swapped: got %v", err)
	}
	mlSwapped := sig
	mlSwapped.MLDSA = other.MLDSA
	if err := VerifyBoth(ring, "portfolio", payload, mlSwapped); !errors.Is(err, ErrInvalid) {
		t.Fatalf("ML-DSA swapped: got %v", err)
	}
}

func TestSigner_KindSeparatesDomains(t *testing.T) {
	s := testSigner(t, 1)
	sig, _ := s.Sign("entry", payload)
	if err := VerifyBoth(KeyRing(s.PublicKeys()...), "portfolio", payload, sig); !errors.Is(err, ErrInvalid) {
		t.Fatalf("got %v", err)
	}
	if _, err := s.Sign("invoice", payload); !errors.Is(err, ErrUnknownKind) {
		t.Fatalf("got %v", err)
	}
}

func TestSigner_KeysFromAnotherSignerFail(t *testing.T) {
	sig, _ := testSigner(t, 1).Sign("portfolio", payload)
	other := testSigner(t, 7)
	if err := VerifyBoth(KeyRing(other.PublicKeys()...), "portfolio", payload, sig); !errors.Is(err, ErrUnknownKey) {
		t.Fatalf("got %v", err)
	}
}

func TestPublicKey_IDAndFingerprintFormat(t *testing.T) {
	for _, k := range testSigner(t, 1).PublicKeys() {
		if !regexp.MustCompile(`^[0-9a-f]{16}$`).MatchString(k.KeyID) {
			t.Errorf("key id %q", k.KeyID)
		}
		if !regexp.MustCompile(`^([0-9A-F]{2}:){15}[0-9A-F]{2}$`).MatchString(k.Fingerprint) {
			t.Errorf("fingerprint %q", k.Fingerprint)
		}
	}
}

func TestWriteNewSeeds_LoadsAndRefusesToOverwrite(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "keys")
	if err := WriteNewSeeds(dir); err != nil {
		t.Fatal(err)
	}
	info, err := os.Stat(filepath.Join(dir, ed25519File))
	if err != nil || info.Mode().Perm() != 0o400 || info.Size() != SeedSize {
		t.Fatalf("seed file: %v %v", info, err)
	}
	if _, err := Load(dir); err != nil {
		t.Fatal(err)
	}
	if err := WriteNewSeeds(dir); err == nil {
		t.Fatal("expected refusal to overwrite existing seeds")
	}
}
