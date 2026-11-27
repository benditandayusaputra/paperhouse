package config

import "testing"

func TestLoad_DefaultsForLocal(t *testing.T) {
	t.Setenv("APP_ENV", "")
	t.Setenv("DEMO_LOGIN_ENABLED", "")
	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.AppEnv != "local" || cfg.Addr != ":8080" || cfg.DemoLoginEnabled {
		t.Fatalf("unexpected defaults: %+v", cfg)
	}
}

func TestLoad_RejectsInvalidValues(t *testing.T) {
	t.Setenv("APP_ENV", "prod")
	t.Setenv("DEMO_LOGIN_ENABLED", "maybe")
	if _, err := Load(); err == nil {
		t.Fatal("expected an error")
	}
}

func TestLoad_RequiresSecretsOutsideLocal(t *testing.T) {
	t.Setenv("APP_ENV", "staging")
	t.Setenv("JWT_SECRET", "short")
	if _, err := Load(); err == nil {
		t.Fatal("expected an error for a short JWT_SECRET in staging")
	}
}

func TestLoad_GeneratesLocalSecrets(t *testing.T) {
	t.Setenv("APP_ENV", "local")
	t.Setenv("JWT_SECRET", "")
	cfg, err := Load()
	if err != nil || len(cfg.JWTSecret) < 32 || !cfg.GeneratedSecrets {
		t.Fatalf("%v %v", len(cfg.JWTSecret), err)
	}
}
