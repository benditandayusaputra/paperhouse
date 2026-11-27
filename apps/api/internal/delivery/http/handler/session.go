package handler

import (
	"crypto/sha256"
	"encoding/hex"
	"time"

	"github.com/gofiber/fiber/v3"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/auth"
)

const (
	CookieAccess  = "ph_at"
	CookieRefresh = "ph_rt"
	CookieCSRF    = "ph_csrf"
	CookieOAuth   = "ph_oauth"
	CookieBlocked = "ph_blocked"
	authPath      = "/api/v1/auth"
	ActorKey      = "actor"
)

type Cookies struct {
	Secure     bool
	IPSalt     string
	SessionTTL time.Duration
}

func (k Cookies) set(c fiber.Ctx, name, value, path string, expires time.Time) {
	c.Cookie(&fiber.Cookie{
		Name: name, Value: value, Path: path, Expires: expires,
		HTTPOnly: true, Secure: k.Secure, SameSite: fiber.CookieSameSiteLaxMode,
	})
}

func (k Cookies) clear(c fiber.Ctx, name, path string) {
	k.set(c, name, "", path, time.Unix(0, 0))
}

func (k Cookies) SetSession(c fiber.Ctx, t auth.Tokens) {
	k.set(c, CookieAccess, t.Access, "/", t.RefreshExpires)
	k.set(c, CookieRefresh, t.Refresh, authPath, t.RefreshExpires)
}

func (k Cookies) SetAccess(c fiber.Ctx, access string, now time.Time) {
	k.set(c, CookieAccess, access, "/", now.Add(k.SessionTTL))
}

func (k Cookies) ClearSession(c fiber.Ctx) {
	k.clear(c, CookieAccess, "/")
	k.clear(c, CookieRefresh, authPath)
}

func (k Cookies) Meta(c fiber.Ctx) auth.Meta {
	sum := sha256.Sum256([]byte(k.IPSalt + c.IP()))
	ua := c.Get(fiber.HeaderUserAgent)
	if len(ua) > 200 {
		ua = ua[:200]
	}
	return auth.Meta{UserAgent: ua, IPHash: hex.EncodeToString(sum[:16])}
}

func ActorOf(c fiber.Ctx) domain.Actor {
	actor, _ := c.Locals(ActorKey).(domain.Actor)
	return actor
}
