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
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/gemini"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/oidc"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/realtime"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/signer"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/storage"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/token"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/repository/postgres"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/account"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/admin"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/agreements"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/applications"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/auth"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/consent"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/files"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/funding"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/keys"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/logbook"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/notifications"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/paste"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/portfolio"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/projects"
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

	if cfg.GeneratedSecrets {
		logger.Warn("JWT_SECRET or COOKIE_SECRET missing: using random values, sessions end when the API restarts")
	}
	if cfg.MigrateOnStart {
		if err := postgres.MigrateUp(cfg.DatabaseURL); err != nil {
			return err
		}
	}
	sign, err := signer.Load(cfg.SigningKeyDir)
	if err != nil {
		return err
	}
	pool, err := postgres.NewPool(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	keyService := keys.NewService(postgres.NewSigningKeys(pool))
	if err := keyService.Bootstrap(ctx, signingKeys(sign)); err != nil {
		return fmt.Errorf("store signing public keys: %w", err)
	}
	issuer, err := token.NewIssuer(cfg.JWTSecret, cfg.AccessTokenTTL)
	if err != nil {
		return err
	}
	sealer, err := token.NewSealer(cfg.CookieSecret)
	if err != nil {
		return err
	}
	clk := clock.Real{}
	tx := postgres.NewTxManager(pool)
	users := postgres.NewUsers(pool)

	notifier := &notifications.Service{
		Repo: postgres.NewNotifications(pool), Agreements: postgres.NewAgreements(pool), Entries: postgres.NewLogbook(pool), Clock: clk,
	}
	notifier.Start(ctx, time.Hour, func(err error) { logger.Error("log due reminders failed", "error", err) })
	hub := realtime.NewHub()
	go func() {
		<-ctx.Done()
		hub.Close()
	}()
	go postgres.Listen(ctx, pool, "ph_notifications", hub.Publish, func(err error) { logger.Warn("notification listener restarting", "error", err) })

	var drafter paste.Drafter
	if cfg.GeminiAPIKey != "" {
		g, err := gemini.New(ctx, cfg.GeminiAPIKey, cfg.GeminiModel)
		if err != nil {
			return fmt.Errorf("gemini client: %w", err)
		}
		drafter = g
	}

	app := httpdelivery.NewRouter(httpdelivery.Deps{
		Config:          cfg,
		Logger:          logger,
		Clock:           clk,
		ReadinessChecks: []handler.ReadinessCheck{pool.Ping},
		Keys:            keyService,
		Issuer:          issuer,
		Sealer:          sealer,
		Google:          oidc.NewGoogle(cfg.GoogleClientID, cfg.GoogleClientSecret, cfg.GoogleRedirectURL),
		Auth: &auth.Service{
			Users: users, Sessions: postgres.NewSessions(pool), Domains: postgres.NewDomains(pool),
			Audit: postgres.NewAudit(pool), Tx: tx, Clock: clk, Issuer: issuer,
			Config: auth.Config{RefreshTTL: cfg.RefreshTokenTTL, DemoEnabled: cfg.DemoLoginEnabled},
		},
		Account: &account.Service{Users: users, Audit: postgres.NewAudit(pool), Tx: tx, Clock: clk},
		Admin:   &admin.Service{Repo: postgres.NewAdmin(pool), Users: users, Audit: postgres.NewAudit(pool), Tx: tx, Clock: clk},
		Funding: &funding.Service{Repo: postgres.NewFunding(pool), Projects: postgres.NewProjects(pool), Notify: postgres.NewNotifications(pool), Audit: postgres.NewAudit(pool), Tx: tx, Clock: clk},
		Consent: &consent.Service{Repo: postgres.NewConsent(pool), Projects: postgres.NewProjects(pool), Users: users, Notify: postgres.NewNotifications(pool), Audit: postgres.NewAudit(pool), Tx: tx, Clock: clk, BaseURL: cfg.AppBaseURL},
		Paste:   &paste.Service{Repo: postgres.NewPasteDrafts(pool), Projects: postgres.NewProjects(pool), Drafter: drafter, Clock: clk},
		Hub:     hub,
		Projects: &projects.Service{
			Repo: postgres.NewProjects(pool), Users: users, Audit: postgres.NewAudit(pool), Tx: tx, Clock: clk,
		},
		Reference: postgres.NewReference(pool),
		Applications: &applications.Service{
			Notify: postgres.NewNotifications(pool),
			Repo:   postgres.NewApplications(pool), Projects: postgres.NewProjects(pool), Users: users,
			Files: postgres.NewFiles(pool), Tx: tx, Clock: clk,
		},
		Agreements: &agreements.Service{
			Repo: postgres.NewAgreements(pool), Notify: postgres.NewNotifications(pool), Audit: postgres.NewAudit(pool),
			Signer: sign, Tx: tx, Clock: clk,
		},
		Logbook: &logbook.Service{
			Repo: postgres.NewLogbook(pool), Agreements: postgres.NewAgreements(pool), Files: postgres.NewFiles(pool),
			Notify: postgres.NewNotifications(pool), Audit: postgres.NewAudit(pool), Signer: sign, Tx: tx, Clock: clk,
		},
		Portfolio: &portfolio.Service{
			Repo: postgres.NewPortfolios(pool), Entries: postgres.NewLogbook(pool), Agreements: postgres.NewAgreements(pool),
			Users: users, Keys: postgres.NewSigningKeys(pool), Audit: postgres.NewAudit(pool), Signer: sign, Tx: tx, Clock: clk,
			BaseURL: cfg.AppBaseURL,
		},
		Notifications: notifier,
		Files: &files.Service{
			Repo: postgres.NewFiles(pool), Storage: storage.Disk{Dir: cfg.UploadDir}, Clock: clk, MaxUploadMB: cfg.MaxUploadMB,
		},
	})
	logger.Info("api listening", "addr", cfg.Addr, "env", cfg.AppEnv)
	return app.Listen(cfg.Addr, fiber.ListenConfig{GracefulContext: ctx, DisableStartupMessage: true})
}

func signingKeys(s *signer.Signer) []domain.SigningKey {
	var out []domain.SigningKey
	for _, k := range s.PublicKeys() {
		out = append(out, domain.SigningKey{KeyID: k.KeyID, Algorithm: k.Algorithm, PublicKey: k.Bytes, Fingerprint: k.Fingerprint})
	}
	return out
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
