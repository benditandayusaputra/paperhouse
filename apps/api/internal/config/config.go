package config

import (
	"crypto/rand"
	"fmt"
	"log/slog"
	"os"
	"strconv"
	"time"
)

type Features struct {
	PasteToPost bool
	Consent     bool
	Funding     bool
}

type Config struct {
	AppEnv                string
	AppBaseURL            string
	Addr                  string
	DatabaseURL           string
	SigningKeyDir         string
	MigrateOnStart        bool
	DemoLoginEnabled      bool
	Features              Features
	LogLevel              slog.Level
	GoogleClientID        string
	GoogleClientSecret    string
	GoogleRedirectURL     string
	JWTSecret             []byte
	CookieSecret          []byte
	CookieSecure          bool
	AccessTokenTTL        time.Duration
	RefreshTokenTTL       time.Duration
	RateLimitAuthPerMin   int
	RateLimitPublicPerMin int
	IPHashSalt            string
	GeminiAPIKey          string
	GeminiModel           string
	UploadDir             string
	MaxUploadMB           int
	GeneratedSecrets      bool
}

func Load() (Config, error) {
	var errs []error
	boolEnv := func(key string, fallback bool) bool {
		v := os.Getenv(key)
		if v == "" {
			return fallback
		}
		b, err := strconv.ParseBool(v)
		if err != nil {
			errs = append(errs, fmt.Errorf("%s: %w", key, err))
		}
		return b
	}
	durationEnv := func(key string, fallback time.Duration) time.Duration {
		v := os.Getenv(key)
		if v == "" {
			return fallback
		}
		d, err := time.ParseDuration(v)
		if err != nil || d <= 0 {
			errs = append(errs, fmt.Errorf("%s: invalid duration %q", key, v))
		}
		return d
	}
	intEnv := func(key string, fallback int) int {
		v := os.Getenv(key)
		if v == "" {
			return fallback
		}
		n, err := strconv.Atoi(v)
		if err != nil || n <= 0 {
			errs = append(errs, fmt.Errorf("%s: invalid number %q", key, v))
		}
		return n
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
		GoogleClientID:        os.Getenv("GOOGLE_CLIENT_ID"),
		GoogleClientSecret:    os.Getenv("GOOGLE_CLIENT_SECRET"),
		GoogleRedirectURL:     stringEnv("GOOGLE_REDIRECT_URL", "http://localhost:8080/api/v1/auth/google/callback"),
		JWTSecret:             []byte(os.Getenv("JWT_SECRET")),
		CookieSecret:          []byte(os.Getenv("COOKIE_SECRET")),
		CookieSecure:          boolEnv("COOKIE_SECURE", false),
		AccessTokenTTL:        durationEnv("ACCESS_TOKEN_TTL", 15*time.Minute),
		RefreshTokenTTL:       durationEnv("REFRESH_TOKEN_TTL", 336*time.Hour),
		RateLimitAuthPerMin:   intEnv("RATE_LIMIT_AUTH_PER_MIN", 10),
		RateLimitPublicPerMin: intEnv("RATE_LIMIT_PUBLIC_PER_MIN", 60),
		IPHashSalt:            os.Getenv("IP_HASH_SALT"),
		GeminiAPIKey:          os.Getenv("GEMINI_API_KEY"),
		GeminiModel:           stringEnv("GEMINI_MODEL", "gemini-3.1-flash-lite"),
		UploadDir:             stringEnv("UPLOAD_DIR", "./.uploads"),
		MaxUploadMB:           intEnv("MAX_UPLOAD_MB", 10),
	}
	if err := cfg.LogLevel.UnmarshalText([]byte(stringEnv("LOG_LEVEL", "info"))); err != nil {
		errs = append(errs, fmt.Errorf("LOG_LEVEL: %w", err))
	}
	switch cfg.AppEnv {
	case "local":
		cfg.fillLocalSecrets()
	case "staging", "production":
		for name, secret := range map[string][]byte{"JWT_SECRET": cfg.JWTSecret, "COOKIE_SECRET": cfg.CookieSecret, "IP_HASH_SALT": []byte(cfg.IPHashSalt)} {
			if len(secret) < 32 {
				errs = append(errs, fmt.Errorf("%s: at least 32 characters are required outside local", name))
			}
		}
	default:
		errs = append(errs, fmt.Errorf("APP_ENV: unknown value %q", cfg.AppEnv))
	}
	if len(errs) > 0 {
		return Config{}, fmt.Errorf("invalid configuration: %v", errs)
	}
	return cfg, nil
}

func (c *Config) fillLocalSecrets() {
	fill := func(b *[]byte) {
		if len(*b) < 32 {
			*b = []byte(rand.Text() + rand.Text())
			c.GeneratedSecrets = true
		}
	}
	fill(&c.JWTSecret)
	fill(&c.CookieSecret)
	if c.IPHashSalt == "" {
		c.IPHashSalt = rand.Text()
	}
}

func stringEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
