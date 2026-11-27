package domain

import "time"

const (
	SignInGoogle = "google"
	SignInDemo   = "demo"
)

type Session struct {
	ID          string
	UserID      string
	FamilyID    string
	RefreshHash []byte
	Method      string
	UserAgent   string
	IPHash      string
	ExpiresAt   time.Time
	RotatedAt   *time.Time
	RevokedAt   *time.Time
}

func (s Session) Spent() bool { return s.RotatedAt != nil || s.RevokedAt != nil }
