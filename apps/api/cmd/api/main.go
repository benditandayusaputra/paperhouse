package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/gofiber/fiber/v3"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/config"
	httpdelivery "github.com/benditandayusaputra/paperhouse/apps/api/internal/delivery/http"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/delivery/http/handler"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/repository/postgres"
)

func main() {
	if err := run(os.Args[1:]); err != nil {
		slog.Error("api stopped", "error", err)
		os.Exit(1)
	}
}

func run(args []string) error {
	if len(args) == 1 && args[0] == "healthcheck" {
		return healthcheck()
	}
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	logger := newLogger(cfg)
	slog.SetDefault(logger)
	if cfg.DatabaseURL == "" {
		return errors.New("DATABASE_URL is required")
	}

	if len(args) > 0 {
		return runCommand(cfg, args)
	}
	return serve(cfg, logger)
}

func runCommand(cfg config.Config, args []string) error {
	if args[0] != "migrate" || len(args) != 2 {
		return fmt.Errorf("usage: api [migrate up|down]")
	}
	switch args[1] {
	case "up":
		return postgres.MigrateUp(cfg.DatabaseURL)
	case "down":
		return postgres.MigrateDown(cfg.DatabaseURL)
	}
	return fmt.Errorf("unknown migrate direction %q", args[1])
}

func serve(cfg config.Config, logger *slog.Logger) error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	if cfg.MigrateOnStart {
		if err := postgres.MigrateUp(cfg.DatabaseURL); err != nil {
			return err
		}
	}
	pool, err := postgres.NewPool(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	app := httpdelivery.NewRouter(httpdelivery.Deps{
		Config:          cfg,
		Logger:          logger,
		ReadinessChecks: []handler.ReadinessCheck{pool.Ping},
	})
	logger.Info("api listening", "addr", cfg.Addr, "env", cfg.AppEnv)
	return app.Listen(cfg.Addr, fiber.ListenConfig{GracefulContext: ctx, DisableStartupMessage: true})
}

func healthcheck() error {
	addr := os.Getenv("API_ADDR")
	if addr == "" {
		addr = ":8080"
	}
	client := http.Client{Timeout: 3 * time.Second}
	resp, err := client.Get("http://127.0.0.1" + addr[strings.LastIndex(addr, ":"):] + "/api/v1/readyz")
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("readyz answered %d", resp.StatusCode)
	}
	return nil
}

func newLogger(cfg config.Config) *slog.Logger {
	opts := &slog.HandlerOptions{Level: cfg.LogLevel}
	if cfg.AppEnv == "local" {
		return slog.New(slog.NewTextHandler(os.Stdout, opts))
	}
	return slog.New(slog.NewJSONHandler(os.Stdout, opts))
}
