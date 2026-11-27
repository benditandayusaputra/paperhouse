package http

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http/httptest"
	"testing"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/config"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/delivery/http/handler"
)

func newTestRouter(checks ...handler.ReadinessCheck) *Deps {
	return &Deps{
		Config:          config.Config{AppBaseURL: "http://localhost:3000", DemoLoginEnabled: true},
		Logger:          slog.New(slog.DiscardHandler),
		ReadinessChecks: checks,
	}
}

func get(t *testing.T, deps *Deps, path string) (int, map[string]any, string) {
	t.Helper()
	resp, err := NewRouter(*deps).Test(httptest.NewRequest("GET", path, nil))
	if err != nil {
		t.Fatal(err)
	}
	raw, _ := io.ReadAll(resp.Body)
	var body map[string]any
	if err := json.Unmarshal(raw, &body); err != nil {
		t.Fatalf("body is not JSON: %s", raw)
	}
	return resp.StatusCode, body, resp.Header.Get("X-Request-Id")
}

func TestHealthz(t *testing.T) {
	status, _, reqID := get(t, newTestRouter(), "/api/v1/healthz")
	if status != 200 || reqID == "" {
		t.Fatalf("status %d, request id %q", status, reqID)
	}
}

func TestReadyz_ReportsFailedCheck(t *testing.T) {
	failing := func(context.Context) error { return errors.New("db down") }
	status, body, _ := get(t, newTestRouter(failing), "/api/v1/readyz")
	if status != 503 || body["error"].(map[string]any)["code"] != "not_ready" {
		t.Fatalf("status %d, body %v", status, body)
	}
}

func TestConfig_ExposesDemoLoginAndFlags(t *testing.T) {
	status, body, _ := get(t, newTestRouter(), "/api/v1/config")
	data := body["data"].(map[string]any)
	if status != 200 || data["demoLogin"] != true || data["features"].(map[string]any)["funding"] != false {
		t.Fatalf("status %d, body %v", status, body)
	}
}

func TestUnknownRoute_UsesErrorEnvelope(t *testing.T) {
	status, body, _ := get(t, newTestRouter(), "/api/v1/nope")
	e := body["error"].(map[string]any)
	if status != 404 || e["code"] != "not_found" || e["requestId"] == "" {
		t.Fatalf("status %d, body %v", status, body)
	}
}
