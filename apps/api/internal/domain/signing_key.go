package domain

import "time"

type SigningKey struct {
	KeyID       string
	Algorithm   string
	PublicKey   []byte
	Fingerprint string
	CreatedAt   time.Time
	RetiredAt   *time.Time
}
