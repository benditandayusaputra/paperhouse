package handler

import (
	"context"
	"time"

	"github.com/gofiber/fiber/v3"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/config"
)

type ReadinessCheck func(ctx context.Context) error

type System struct {
	Config config.Config
	Checks []ReadinessCheck
}

type configResponse struct {
	AppBaseURL string           `json:"appBaseUrl"`
	DemoLogin  bool             `json:"demoLogin"`
	Features   featuresResponse `json:"features"`
}

type featuresResponse struct {
	PasteToPost bool `json:"pasteToPost"`
	Consent     bool `json:"consent"`
	Funding     bool `json:"funding"`
}

func (h System) Healthz(c fiber.Ctx) error {
	return Data(c, fiber.StatusOK, fiber.Map{"status": "ok"})
}

func (h System) Readyz(c fiber.Ctx) error {
	ctx, cancel := context.WithTimeout(c.Context(), 2*time.Second)
	defer cancel()
	for _, check := range h.Checks {
		if err := check(ctx); err != nil {
			return Fail(c, fiber.StatusServiceUnavailable, "not_ready", "The service is not ready.")
		}
	}
	return Data(c, fiber.StatusOK, fiber.Map{"status": "ready"})
}

func (h System) PublicConfig(c fiber.Ctx) error {
	return Data(c, fiber.StatusOK, configResponse{
		AppBaseURL: h.Config.AppBaseURL,
		DemoLogin:  h.Config.DemoLoginEnabled,
		Features: featuresResponse{
			PasteToPost: h.Config.Features.PasteToPost,
			Consent:     h.Config.Features.Consent,
			Funding:     h.Config.Features.Funding,
		},
	})
}
