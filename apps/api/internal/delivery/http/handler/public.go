package handler

import (
	"context"
	"time"

	"github.com/gofiber/fiber/v3"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

type KeyLister interface {
	List(ctx context.Context) ([]domain.SigningKey, error)
}

type Public struct {
	Keys KeyLister
}

type publicKeyResponse struct {
	KeyID       string     `json:"keyId"`
	Algorithm   string     `json:"algorithm"`
	Fingerprint string     `json:"fingerprint"`
	PublicKey   []byte     `json:"publicKey"`
	CreatedAt   time.Time  `json:"createdAt"`
	RetiredAt   *time.Time `json:"retiredAt"`
}

func (h Public) SigningKeys(c fiber.Ctx) error {
	keys, err := h.Keys.List(c.Context())
	if err != nil {
		return err
	}
	out := make([]publicKeyResponse, len(keys))
	for i, k := range keys {
		out[i] = publicKeyResponse{
			KeyID:       k.KeyID,
			Algorithm:   k.Algorithm,
			Fingerprint: k.Fingerprint,
			PublicKey:   k.PublicKey,
			CreatedAt:   k.CreatedAt.UTC(),
			RetiredAt:   k.RetiredAt,
		}
	}
	return Data(c, fiber.StatusOK, out)
}
