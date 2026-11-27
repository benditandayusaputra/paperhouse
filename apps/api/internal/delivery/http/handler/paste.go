package handler

import (
	"github.com/gofiber/fiber/v3"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/paste"
)

type Paste struct {
	Service *paste.Service
}

type draftFieldDTO struct {
	Value         any    `json:"value,omitempty"`
	SourcePhrase  string `json:"sourcePhrase,omitempty"`
	AIDrafted     bool   `json:"aiDrafted"`
	MissingReason string `json:"missingReason,omitempty"`
}

func (h Paste) Draft(c fiber.Ctx) error {
	id, err := idParam(c, "projectId")
	if err != nil {
		return err
	}
	var in struct {
		Message string `json:"message"`
	}
	if err := bind(c, &in); err != nil {
		return err
	}
	d, err := h.Service.Draft(c.Context(), ActorOf(c), id, in.Message)
	if err != nil {
		return err
	}
	fields := make(map[string]draftFieldDTO, len(d.Fields))
	for k, f := range d.Fields {
		fields[k] = draftFieldDTO{Value: f.Value, SourcePhrase: f.SourcePhrase, AIDrafted: f.Value != nil, MissingReason: f.MissingReason}
	}
	return Data(c, fiber.StatusOK, fiber.Map{"id": d.ID, "model": d.Model, "redactedMessage": d.Redacted, "fields": fields})
}
