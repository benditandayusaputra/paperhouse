package handler

import (
	"context"
	"strings"

	"github.com/gofiber/fiber/v3"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

type ReferenceSource interface {
	SuggestSkills(ctx context.Context, prefix string, limit int) ([]string, error)
	Programs(ctx context.Context) ([]string, error)
}

type Reference struct {
	Source ReferenceSource
}

func (h Reference) CreditRoles(c fiber.Ctx) error {
	out := make([]fiber.Map, len(domain.CreditRoles))
	for i, r := range domain.CreditRoles {
		out[i] = fiber.Map{"key": r.Key, "label": r.Label, "definition": r.Definition}
	}
	return Data(c, fiber.StatusOK, out)
}

func (h Reference) Skills(c fiber.Ctx) error {
	q := strings.TrimSpace(c.Query("q"))
	if len([]rune(q)) > 40 {
		q = string([]rune(q)[:40])
	}
	list, err := h.Source.SuggestSkills(c.Context(), q, 20)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, list)
}

func (h Reference) Programs(c fiber.Ctx) error {
	list, err := h.Source.Programs(c.Context())
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, list)
}
