package http

import (
	"log/slog"

	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/recover"
	"github.com/gofiber/fiber/v3/middleware/requestid"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/config"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/delivery/http/handler"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/delivery/http/middleware"
)

type Deps struct {
	Config          config.Config
	Logger          *slog.Logger
	ReadinessChecks []handler.ReadinessCheck
	Keys            handler.KeyLister
}

func NewRouter(deps Deps) *fiber.App {
	app := fiber.New(fiber.Config{
		AppName:      "paperhouse-api",
		ErrorHandler: handler.ErrorHandler,
	})
	app.Use(requestid.New())
	app.Use(middleware.Logging(deps.Logger))
	app.Use(recover.New())

	system := handler.System{Config: deps.Config, Checks: deps.ReadinessChecks}
	v1 := app.Group("/api/v1")
	v1.Get("/healthz", system.Healthz)
	v1.Get("/readyz", system.Readyz)
	v1.Get("/config", system.PublicConfig)

	public := handler.Public{Keys: deps.Keys}
	v1.Get("/public/keys", public.SigningKeys)
	return app
}
