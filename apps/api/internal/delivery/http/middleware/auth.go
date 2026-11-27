package middleware

import (
	"crypto/subtle"
	"errors"

	"github.com/gofiber/fiber/v3"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/delivery/http/handler"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/token"
)

func CSRF(secure bool) fiber.Handler {
	return func(c fiber.Ctx) error {
		cookie := c.Cookies(handler.CookieCSRF)
		if cookie == "" {
			cookie = token.RandomString(16)
			c.Cookie(&fiber.Cookie{
				Name: handler.CookieCSRF, Value: cookie, Path: "/",
				Secure: secure, SameSite: fiber.CookieSameSiteLaxMode, SessionOnly: true,
			})
		}
		switch c.Method() {
		case fiber.MethodGet, fiber.MethodHead, fiber.MethodOptions:
			return c.Next()
		}
		header := c.Get("X-CSRF-Token")
		if header == "" || subtle.ConstantTimeCompare([]byte(header), []byte(cookie)) != 1 {
			return domain.ErrCSRF
		}
		return c.Next()
	}
}

func Authenticate(issuer *token.Issuer, clk clock.Clock) fiber.Handler {
	return func(c fiber.Ctx) error {
		raw := c.Cookies(handler.CookieAccess)
		if raw == "" {
			return domain.ErrUnauthenticated
		}
		claims, err := issuer.Parse(raw, clk.Now())
		switch {
		case errors.Is(err, token.ErrExpired):
			return domain.ErrTokenExpired
		case err != nil:
			return domain.ErrUnauthenticated
		}
		c.Locals(handler.ActorKey, domain.Actor{
			UserID:    claims.Subject,
			SessionID: claims.SessionID,
			Caps:      domain.CapabilitiesFrom(claims.Caps),
		})
		return c.Next()
	}
}

func RequireCap(cap string) fiber.Handler {
	return func(c fiber.Ctx) error {
		if !handler.ActorOf(c).Caps.Has(cap) {
			return domain.ErrForbidden
		}
		return c.Next()
	}
}

func RequireFeature(enabled bool) fiber.Handler {
	return func(c fiber.Ctx) error {
		if !enabled {
			return domain.ErrFeatureDisabled
		}
		return c.Next()
	}
}
