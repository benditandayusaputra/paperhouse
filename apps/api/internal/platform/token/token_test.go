package token

import (
	"bytes"
	"errors"
	"strings"
	"testing"
	"time"
)

var secret = bytes.Repeat([]byte("k"), 32)

func TestIssuer_RoundTripAndExpiry(t *testing.T) {
	iss, _ := NewIssuer(secret, 15*time.Minute)
	now := time.Date(2026, 11, 27, 2, 0, 0, 0, time.UTC)
	raw, err := iss.Issue("user-1", "session-1", []string{"student"}, now)
	if err != nil {
		t.Fatal(err)
	}
	claims, err := iss.Parse(raw, now.Add(time.Minute))
	if err != nil || claims.Subject != "user-1" || claims.SessionID != "session-1" || claims.Caps[0] != "student" {
		t.Fatalf("%+v %v", claims, err)
	}
	if _, err := iss.Parse(raw, now.Add(16*time.Minute)); !errors.Is(err, ErrExpired) {
		t.Fatalf("got %v", err)
	}
}

func TestIssuer_RejectsTamperedAndForeignTokens(t *testing.T) {
	iss, _ := NewIssuer(secret, time.Minute)
	other, _ := NewIssuer(bytes.Repeat([]byte("x"), 32), time.Minute)
	now := time.Now()
	raw, _ := other.Issue("user-1", "s", nil, now)
	if _, err := iss.Parse(raw, now); !errors.Is(err, ErrInvalid) {
		t.Fatalf("foreign: %v", err)
	}
	if _, err := iss.Parse("not.a.jwt", now); !errors.Is(err, ErrInvalid) {
		t.Fatalf("garbage: %v", err)
	}
	if _, err := NewIssuer([]byte("short"), time.Minute); err == nil {
		t.Fatal("short secret accepted")
	}
}

func TestRefreshToken_HashIsStable(t *testing.T) {
	raw, hash, err := NewRefreshToken()
	if err != nil || len(raw) != 43 || !bytes.Equal(hash, HashRefresh(raw)) {
		t.Fatalf("%s %x %v", raw, hash, err)
	}
}

func TestSealer_OpenRejectsTamperingAndExpiry(t *testing.T) {
	s, _ := NewSealer(secret)
	now := time.Now()
	raw, _ := s.Seal(map[string]string{"email": "x@gmail.com"}, now.Add(5*time.Minute))
	var out map[string]string
	if err := s.Open(raw, now, &out); err != nil || out["email"] != "x@gmail.com" {
		t.Fatalf("%v %v", out, err)
	}
	tampered := strings.Replace(raw, raw[:4], "AAAA", 1)
	if err := s.Open(tampered, now, &out); !errors.Is(err, ErrInvalid) {
		t.Fatalf("tampered: %v", err)
	}
	if err := s.Open(raw, now.Add(6*time.Minute), &out); !errors.Is(err, ErrExpired) {
		t.Fatalf("expired: %v", err)
	}
}
