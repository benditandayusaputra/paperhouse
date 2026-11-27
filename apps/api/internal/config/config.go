package config

import (
	"fmt"
	"log/slog"
	"os"
	"strconv"
)

type Features struct {
	PasteToPost bool
	Consent     bool
	Funding     bool
}

type Config struct {
	AppEnv           string
	AppBaseURL       string
	Addr             string
	DatabaseURL      string
	SigningKeyDir    string
	MigrateOnStart   bool
	DemoLoginEnabled bool
	Features         Features
	LogLevel         slog.Level
}

func Load() (Config, error) {
	var errs []error
	boolEnv := func(key string, fallback bool) bool {
		v, ok := os.LookupEnv(key)
		if !ok || v == "" {
			return fallback
		}
		b, err := strconv.ParseBool(v)
		if err != nil {
			errs = append(errs, fmt.Errorf("%s: %w", key, err))
		}
		return b
	}
	cfg := Config{
		AppEnv:           stringEnv("APP_ENV", "local"),
		AppBaseURL:       stringEnv("APP_BASE_URL", "http://localhost:3000"),
		Addr:             stringEnv("API_ADDR", ":8080"),
		DatabaseURL:      stringEnv("DATABASE_URL", ""),
		SigningKeyDir:    stringEnv("SIGNING_KEY_DIR", "./.keys"),
		MigrateOnStart:   boolEnv("MIGRATE_ON_START", false),
		DemoLoginEnabled: boolEnv("DEMO_LOGIN_ENABLED", false),
		Features: Features{
			PasteToPost: boolEnv("FEATURE_PASTE_TO_POST", false),
			Consent:     boolEnv("FEATURE_CONSENT", false),
			Funding:     boolEnv("FEATURE_FUNDING", false),
		},
	}
	if err := cfg.LogLevel.UnmarshalText([]byte(stringEnv("LOG_LEVEL", "info"))); err != nil {
		errs = append(errs, fmt.Errorf("LOG_LEVEL: %w", err))
	}
	switch cfg.AppEnv {
	case "local", "staging", "production":
	default:
		errs = append(errs, fmt.Errorf("APP_ENV: unknown value %q", cfg.AppEnv))
	}
	if len(errs) > 0 {
		return Config{}, fmt.Errorf("invalid configuration: %v", errs)
	}
	return cfg, nil
}

func stringEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
