//go:build integration

package http

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	nethttp "net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/config"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/oidc"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/realtime"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/signer"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/storage"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/token"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/repository/postgres"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/testsupport/pgtest"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/account"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/admin"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/agreements"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/applications"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/auth"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/consent"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/files"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/funding"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/logbook"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/notifications"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/paste"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/portfolio"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/projects"
)

type fakeGoogle struct{ next oidc.Identity }

func (f *fakeGoogle) AuthURL(_ context.Context, state, nonce, verifier string) (string, error) {
	return "https://accounts.example/auth?state=" + url.QueryEscape(state), nil
}

func (f *fakeGoogle) Exchange(context.Context, string, string, string) (oidc.Identity, error) {
	return f.next, nil
}

func testSigner(t *testing.T) *signer.Signer {
	t.Helper()
	s, err := signer.New(bytes.Repeat([]byte{1}, 32), bytes.Repeat([]byte{2}, 32))
	if err != nil {
		t.Fatal(err)
	}
	return s
}

type harness struct {
	t       *testing.T
	app     *fiber.App
	pool    *pgxpool.Pool
	google  *fakeGoogle
	clock   *clock.Fixed
	drafter *fakeDrafter
	hub     *realtime.Hub
}

func newHarness(t *testing.T) *harness {
	t.Helper()
	return newHarnessWith(t, config.Features{PasteToPost: true, Consent: true, Funding: true})
}

func newHarnessWith(t *testing.T, features config.Features) *harness {
	t.Helper()
	pool, _ := pgtest.NewDatabase(t)
	clk := &clock.Fixed{At: time.Date(2026, 11, 27, 3, 0, 0, 0, time.UTC)}
	cfg := config.Config{
		AppBaseURL: "http://web.test", DemoLoginEnabled: true, RateLimitAuthPerMin: 1000, RateLimitPublicPerMin: 1000, MaxUploadMB: 10,
		RefreshTokenTTL: 336 * time.Hour, Features: features,
	}
	issuer, _ := token.NewIssuer(bytes.Repeat([]byte("j"), 32), 15*time.Minute)
	sealer, _ := token.NewSealer(bytes.Repeat([]byte("c"), 32))
	tx := postgres.NewTxManager(pool)
	users := postgres.NewUsers(pool)
	google := &fakeGoogle{}
	drafter := &fakeDrafter{}
	hub := realtime.NewHub()
	go postgres.Listen(t.Context(), pool, "ph_notifications", hub.Publish, func(error) {})
	app := NewRouter(Deps{
		Config: cfg, Logger: slog.New(slog.DiscardHandler), Clock: clk,
		Issuer: issuer, Sealer: sealer, Google: google,
		Auth: &auth.Service{
			Users: users, Sessions: postgres.NewSessions(pool), Domains: postgres.NewDomains(pool),
			Audit: postgres.NewAudit(pool), Tx: tx, Clock: clk, Issuer: issuer,
			Config: auth.Config{RefreshTTL: cfg.RefreshTokenTTL, DemoEnabled: true},
		},
		Account: &account.Service{Users: users, Audit: postgres.NewAudit(pool), Tx: tx, Clock: clk},
		Admin:   &admin.Service{Repo: postgres.NewAdmin(pool), Users: users, Audit: postgres.NewAudit(pool), Tx: tx, Clock: clk},
		Funding: &funding.Service{Repo: postgres.NewFunding(pool), Projects: postgres.NewProjects(pool), Notify: postgres.NewNotifications(pool), Audit: postgres.NewAudit(pool), Tx: tx, Clock: clk},
		Consent: &consent.Service{Repo: postgres.NewConsent(pool), Projects: postgres.NewProjects(pool), Users: users, Notify: postgres.NewNotifications(pool), Audit: postgres.NewAudit(pool), Tx: tx, Clock: clk, BaseURL: "http://web.test"},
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
			Signer: testSigner(t), Tx: tx, Clock: clk,
		},
		Logbook: &logbook.Service{
			Repo: postgres.NewLogbook(pool), Agreements: postgres.NewAgreements(pool), Files: postgres.NewFiles(pool),
			Notify: postgres.NewNotifications(pool), Audit: postgres.NewAudit(pool), Signer: testSigner(t), Tx: tx, Clock: clk,
		},
		Portfolio: &portfolio.Service{
			Repo: postgres.NewPortfolios(pool), Entries: postgres.NewLogbook(pool), Agreements: postgres.NewAgreements(pool),
			Users: users, Keys: postgres.NewSigningKeys(pool), Audit: postgres.NewAudit(pool), Signer: testSigner(t), Tx: tx, Clock: clk,
			BaseURL: cfg.AppBaseURL,
		},
		Notifications: &notifications.Service{
			Repo: postgres.NewNotifications(pool), Agreements: postgres.NewAgreements(pool), Entries: postgres.NewLogbook(pool), Clock: clk,
		},
		Files: &files.Service{
			Repo: postgres.NewFiles(pool), Storage: storage.Disk{Dir: t.TempDir()}, Clock: clk, MaxUploadMB: 10,
		},
	})
	h := &harness{t: t, app: app, pool: pool, google: google, clock: clk, drafter: drafter, hub: hub}
	for _, k := range testSigner(t).PublicKeys() {
		h.exec(`INSERT INTO signing_keys (key_id, algorithm, public_key, fingerprint) VALUES ($1, $2, $3, $4)`, k.KeyID, k.Algorithm, k.Bytes, k.Fingerprint)
	}
	h.exec(`INSERT INTO campus_domains (domain, audience) VALUES ('student.demo.ac.id', 'students'), ('demo.ac.id', 'staff')`)
	return h
}

func (h *harness) exec(sql string, args ...any) {
	h.t.Helper()
	if _, err := h.pool.Exec(context.Background(), sql, args...); err != nil {
		h.t.Fatal(err)
	}
}

func (h *harness) count(sql string, args ...any) int {
	h.t.Helper()
	var n int
	if err := h.pool.QueryRow(context.Background(), sql, args...).Scan(&n); err != nil {
		h.t.Fatal(err)
	}
	return n
}

func (h *harness) seedPersona(id, email, name string, student, owner bool) {
	h.exec(`INSERT INTO users (id, email, email_domain, name, is_student, is_owner, onboarded_at, signing_ack_at)
	        VALUES ($1, $2::text, split_part($2::text, '@', 2), $3, $4, $5, now(), now())`, id, email, name, student, owner)
}

type browser struct {
	h       *harness
	cookies map[string]string
}

func (h *harness) browser() *browser { return &browser{h: h, cookies: map[string]string{}} }

type response struct {
	status   int
	location string
	body     map[string]any
}

func (b *browser) do(method, path string, body any) response {
	b.h.t.Helper()
	var reader io.Reader
	if body != nil {
		raw, _ := json.Marshal(body)
		reader = bytes.NewReader(raw)
	}
	req := httptest.NewRequest(method, path, reader)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	for name, value := range b.cookies {
		req.AddCookie(&nethttp.Cookie{Name: name, Value: value})
	}
	if method != "GET" {
		req.Header.Set("X-CSRF-Token", b.cookies["ph_csrf"])
	}
	resp, err := b.h.app.Test(req, fiber.TestConfig{Timeout: 10 * time.Second})
	if err != nil {
		b.h.t.Fatal(err)
	}
	for _, c := range resp.Cookies() {
		if c.Value == "" || (!c.Expires.IsZero() && c.Expires.Year() < 2000) {
			delete(b.cookies, c.Name)
		} else {
			b.cookies[c.Name] = c.Value
		}
	}
	out := response{status: resp.StatusCode, location: resp.Header.Get("Location")}
	raw, _ := io.ReadAll(resp.Body)
	_ = json.Unmarshal(raw, &out.body)
	return out
}

func jsonUnmarshal(raw []byte, v any) error { return json.Unmarshal(raw, v) }

func (b *browser) primeCSRF() { b.do("GET", "/api/v1/config", nil) }

func (b *browser) googleSignIn(id oidc.Identity) response {
	b.h.t.Helper()
	b.h.google.next = id
	start := b.do("GET", "/api/v1/auth/google/start?returnTo=/student/explore", nil)
	if start.status != 302 {
		b.h.t.Fatalf("start: %d", start.status)
	}
	u, _ := url.Parse(start.location)
	return b.do("GET", "/api/v1/auth/google/callback?code=abc&state="+url.QueryEscape(u.Query().Get("state")), nil)
}

func errorCode(r response) string {
	e, _ := r.body["error"].(map[string]any)
	code, _ := e["code"].(string)
	return code
}

func TestAuth_F1_2_GmailIsBlockedAndNoAccountIsCreated(t *testing.T) {
	h := newHarness(t)
	b := h.browser()
	res := b.googleSignIn(oidc.Identity{Subject: "g-1", Email: "someone@gmail.com", EmailVerified: true, Name: "Some One"})
	if res.status != 302 || res.location != "http://web.test/signin/not-allowed" {
		t.Fatalf("callback: %d %s", res.status, res.location)
	}
	if n := h.count(`SELECT count(*) FROM users`); n != 0 {
		t.Fatalf("users created: %d", n)
	}
	if n := h.count(`SELECT count FROM blocked_signins WHERE domain = 'gmail.com'`); n != 1 {
		t.Fatalf("blocked count %d", n)
	}
	if n := h.count(`SELECT count(*) FROM audit_events WHERE meta::text LIKE '%Some One%' OR actor_label LIKE '%Some One%' OR subject_label LIKE '%someone%'`); n != 0 {
		t.Fatal("blocked person's name or email stored in the audit log")
	}
	blocked := b.do("GET", "/api/v1/auth/blocked", nil)
	data := blocked.body["data"].(map[string]any)
	if blocked.status != 200 || data["email"] != "someone@gmail.com" || data["domain"] != "gmail.com" || len(data["allowedDomains"].([]any)) != 2 {
		t.Fatalf("blocked: %d %v", blocked.status, blocked.body)
	}
	if again := b.do("GET", "/api/v1/auth/blocked", nil); again.status != 404 {
		t.Fatalf("blocked details should be read once, got %d", again.status)
	}
}

func TestAuth_F1_4_CampusAccountIsCreatedAndStartsOnboarding(t *testing.T) {
	h := newHarness(t)
	b := h.browser()
	res := b.googleSignIn(oidc.Identity{Subject: "g-2", Email: "new.student@student.demo.ac.id", EmailVerified: true, Name: "New Student"})
	if res.status != 302 || res.location != "http://web.test/onboarding" {
		t.Fatalf("callback: %d %s", res.status, res.location)
	}
	me := b.do("GET", "/api/v1/me", nil)
	data := me.body["data"].(map[string]any)
	if me.status != 200 || data["name"] != "New Student" || data["onboardedAt"] != nil || data["googleConnectedAt"] == nil {
		t.Fatalf("me: %d %v", me.status, me.body)
	}
	if n := h.count(`SELECT count(*) FROM audit_events WHERE action = 'sign_in' AND meta->>'method' = 'google'`); n != 1 {
		t.Fatalf("sign_in audit events: %d", n)
	}

	b.primeCSRF()
	invalid := b.do("POST", "/api/v1/me/onboarding", map[string]any{"role": "student", "profile": map[string]any{"name": "N"}})
	fields := invalid.body["error"].(map[string]any)["fields"].(map[string]any)
	if invalid.status != 422 || fields["name"] == nil || fields["signingAcknowledged"] == nil {
		t.Fatalf("invalid onboarding: %d %v", invalid.status, invalid.body)
	}
	done := b.do("POST", "/api/v1/me/onboarding", map[string]any{
		"role":                "both",
		"profile":             map[string]any{"name": "New Student", "program": "Information Systems", "semester": 5, "skills": []string{"Python", "python", "Figma"}},
		"privacy":             map[string]any{"portfolioMode": "share", "discoverable": true},
		"signingAcknowledged": true,
	})
	data = done.body["data"].(map[string]any)
	caps := data["capabilities"].(map[string]any)
	if done.status != 200 || caps["owner"] != true || caps["student"] != true || len(data["skills"].([]any)) != 2 {
		t.Fatalf("onboarding: %d %v", done.status, done.body)
	}
	if view := b.do("PATCH", "/api/v1/me/view", map[string]any{"view": "owner"}); view.status != 204 {
		t.Fatalf("switching to owner after onboarding needs the reissued token: %d %v", view.status, view.body)
	}
	if again := b.do("POST", "/api/v1/me/onboarding", map[string]any{"role": "student", "signingAcknowledged": true, "profile": map[string]any{"name": "New Student"}}); again.status != 409 {
		t.Fatalf("second onboarding: %d", again.status)
	}

	returning := h.browser().googleSignIn(oidc.Identity{Subject: "g-2", Email: "new.student@student.demo.ac.id", EmailVerified: true})
	if returning.location != "http://web.test/student/explore" {
		t.Fatalf("returning user should go to returnTo: %s", returning.location)
	}
}

func TestAuth_UnverifiedEmailIsRejected(t *testing.T) {
	h := newHarness(t)
	res := h.browser().googleSignIn(oidc.Identity{Subject: "g-3", Email: "x@student.demo.ac.id", EmailVerified: false})
	if res.location != "http://web.test/signin?error=unverified" || h.count(`SELECT count(*) FROM users`) != 0 {
		t.Fatalf("got %s", res.location)
	}
}

func TestAuth_CallbackWithWrongStateIsRejected(t *testing.T) {
	h := newHarness(t)
	b := h.browser()
	b.do("GET", "/api/v1/auth/google/start", nil)
	res := b.do("GET", "/api/v1/auth/google/callback?code=abc&state=forged", nil)
	if res.location != "http://web.test/signin?error=expired" {
		t.Fatalf("got %s", res.location)
	}
}

func TestAuth_F1_8_DemoPersonasSignIn(t *testing.T) {
	h := newHarness(t)
	h.seedPersona("019a0000-0000-7000-8000-000000000001", "nadia.putri@student.demo.ac.id", "Nadia Putri", true, false)
	b := h.browser()
	if res := b.do("POST", "/api/v1/auth/demo", map[string]any{"persona": "student"}); errorCode(res) != "csrf_failed" {
		t.Fatalf("demo without CSRF: %d %v", res.status, res.body)
	}
	b.primeCSRF()
	res := b.do("POST", "/api/v1/auth/demo", map[string]any{"persona": "student"})
	if res.status != 200 || res.body["data"].(map[string]any)["initials"] != "NP" {
		t.Fatalf("demo: %d %v", res.status, res.body)
	}
	if me := b.do("GET", "/api/v1/me", nil); me.status != 200 {
		t.Fatalf("me after demo: %d", me.status)
	}
	if missing := b.do("POST", "/api/v1/auth/demo", map[string]any{"persona": "owner"}); missing.status != 404 {
		t.Fatalf("unseeded persona: %d", missing.status)
	}
	if n := h.count(`SELECT count(*) FROM audit_events WHERE action = 'sign_in' AND meta->>'method' = 'demo'`); n != 1 {
		t.Fatalf("demo audit events: %d", n)
	}
}

func TestAuth_F1_3_StudentCannotUseOwnerCapability(t *testing.T) {
	h := newHarness(t)
	h.seedPersona("019a0000-0000-7000-8000-000000000001", "nadia.putri@student.demo.ac.id", "Nadia Putri", true, false)
	b := h.browser()
	b.primeCSRF()
	b.do("POST", "/api/v1/auth/demo", map[string]any{"persona": "student"})
	if res := b.do("PATCH", "/api/v1/me/view", map[string]any{"view": "owner"}); res.status != 403 {
		t.Fatalf("student switching to owner: %d", res.status)
	}
}

func TestAuth_F1_6_RefreshRotatesAndReuseRevokesTheFamily(t *testing.T) {
	h := newHarness(t)
	h.seedPersona("019a0000-0000-7000-8000-000000000001", "nadia.putri@student.demo.ac.id", "Nadia Putri", true, false)
	b := h.browser()
	b.primeCSRF()
	b.do("POST", "/api/v1/auth/demo", map[string]any{"persona": "student"})
	first := b.cookies["ph_rt"]

	h.clock.Advance(16 * time.Minute)
	if res := b.do("GET", "/api/v1/me", nil); errorCode(res) != "token_expired" {
		t.Fatalf("expired access token: %d %v", res.status, res.body)
	}
	if res := b.do("POST", "/api/v1/auth/refresh", nil); res.status != 204 || b.cookies["ph_rt"] == first {
		t.Fatalf("refresh: %d, rotated %v", res.status, b.cookies["ph_rt"] != first)
	}
	if res := b.do("GET", "/api/v1/me", nil); res.status != 200 {
		t.Fatalf("me after refresh: %d", res.status)
	}

	attacker := h.browser()
	attacker.primeCSRF()
	attacker.cookies["ph_rt"] = first
	if res := attacker.do("POST", "/api/v1/auth/refresh", nil); errorCode(res) != "session_revoked" {
		t.Fatalf("reused token: %d %v", res.status, res.body)
	}
	if res := b.do("POST", "/api/v1/auth/refresh", nil); errorCode(res) != "session_revoked" && errorCode(res) != "unauthenticated" {
		t.Fatalf("the whole family should be revoked after reuse: %d %v", res.status, res.body)
	}
	if n := h.count(`SELECT count(*) FROM sessions WHERE revoked_at IS NULL`); n != 0 {
		t.Fatalf("live sessions after reuse: %d", n)
	}
}

func TestAuth_F1_6_LogoutAllRevokesEverySession(t *testing.T) {
	h := newHarness(t)
	h.seedPersona("019a0000-0000-7000-8000-000000000001", "nadia.putri@student.demo.ac.id", "Nadia Putri", true, false)
	phone, laptop := h.browser(), h.browser()
	for _, b := range []*browser{phone, laptop} {
		b.primeCSRF()
		b.do("POST", "/api/v1/auth/demo", map[string]any{"persona": "student"})
	}
	if res := laptop.do("POST", "/api/v1/auth/logout-all", nil); res.status != 204 {
		t.Fatalf("logout-all: %d", res.status)
	}
	if res := phone.do("POST", "/api/v1/auth/refresh", nil); res.status != 401 {
		t.Fatalf("phone refresh after logout-all: %d", res.status)
	}
}

func TestAuth_LogoutRevokesOnlyThisSession(t *testing.T) {
	h := newHarness(t)
	h.seedPersona("019a0000-0000-7000-8000-000000000001", "nadia.putri@student.demo.ac.id", "Nadia Putri", true, false)
	phone, laptop := h.browser(), h.browser()
	for _, b := range []*browser{phone, laptop} {
		b.primeCSRF()
		b.do("POST", "/api/v1/auth/demo", map[string]any{"persona": "student"})
	}
	if res := laptop.do("POST", "/api/v1/auth/logout", nil); res.status != 204 || laptop.cookies["ph_rt"] != "" {
		t.Fatalf("logout: %d", res.status)
	}
	if res := phone.do("POST", "/api/v1/auth/refresh", nil); res.status != 204 {
		t.Fatalf("other device should stay signed in: %d", res.status)
	}
	if !strings.HasPrefix(laptop.do("GET", "/api/v1/me", nil).body["error"].(map[string]any)["code"].(string), "unauth") {
		t.Fatal("me after logout should be unauthenticated")
	}
}
