package handler

import (
	"context"
	"crypto/subtle"
	"errors"
	"log/slog"
	"net/url"
	"time"

	"github.com/gofiber/fiber/v3"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/oidc"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/token"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/auth"
)

type IdentityProvider interface {
	AuthURL(ctx context.Context, state, nonce, verifier string) (string, error)
	Exchange(ctx context.Context, code, verifier, nonce string) (oidc.Identity, error)
}

type Auth struct {
	Service    *auth.Service
	Google     IdentityProvider
	Sealer     *token.Sealer
	Clock      clock.Clock
	Cookies    Cookies
	AppBaseURL string
}

type oauthState struct {
	State    string `json:"s"`
	Nonce    string `json:"n"`
	Verifier string `json:"v"`
	ReturnTo string `json:"r"`
}

type blockedState struct {
	Email  string `json:"e"`
	Domain string `json:"d"`
}

func (h Auth) web(path string) string {
	return h.AppBaseURL + path
}

func (h Auth) GoogleStart(c fiber.Ctx) error {
	st := oauthState{
		State:    token.RandomString(24),
		Nonce:    token.RandomString(24),
		Verifier: token.RandomString(48),
		ReturnTo: domain.SafeReturnTo(c.Query("returnTo")),
	}
	target, err := h.Google.AuthURL(c.Context(), st.State, st.Nonce, st.Verifier)
	if err != nil {
		slog.WarnContext(c.Context(), "google sign-in unavailable", "error", err)
		return c.Redirect().Status(fiber.StatusFound).To(h.web("/signin?error=google_unavailable"))
	}
	expires := h.Clock.Now().Add(10 * time.Minute)
	sealed, err := h.Sealer.Seal(st, expires)
	if err != nil {
		return err
	}
	h.Cookies.set(c, CookieOAuth, sealed, authPath, expires)
	return c.Redirect().Status(fiber.StatusFound).To(target)
}

func (h Auth) GoogleCallback(c fiber.Ctx) error {
	var st oauthState
	err := h.Sealer.Open(c.Cookies(CookieOAuth), h.Clock.Now(), &st)
	h.Cookies.clear(c, CookieOAuth, authPath)
	state := c.Query("state")
	if err != nil || state == "" || subtle.ConstantTimeCompare([]byte(state), []byte(st.State)) != 1 {
		return h.failRedirect(c, "expired")
	}
	if c.Query("error") != "" || c.Query("code") == "" {
		return h.failRedirect(c, "cancelled")
	}
	id, err := h.Google.Exchange(c.Context(), c.Query("code"), st.Verifier, st.Nonce)
	if err != nil {
		slog.WarnContext(c.Context(), "google exchange failed", "error", err)
		return h.failRedirect(c, "failed")
	}
	res, err := h.Service.SignInWithGoogle(c.Context(), auth.Identity(id), h.Cookies.Meta(c))
	switch {
	case errors.Is(err, domain.ErrDomainNotAllowed):
		return h.blocked(c, id.Email)
	case errors.Is(err, auth.ErrEmailNotVerified):
		return h.failRedirect(c, "unverified")
	case err != nil:
		return err
	}
	h.Cookies.SetSession(c, res.Tokens)
	next := res.User.HomePath()
	if res.User.OnboardedAt != nil && st.ReturnTo != "" {
		next = st.ReturnTo
	}
	return c.Redirect().Status(fiber.StatusFound).To(h.web(next))
}

func (h Auth) failRedirect(c fiber.Ctx, reason string) error {
	return c.Redirect().Status(fiber.StatusFound).To(h.web("/signin?error=" + url.QueryEscape(reason)))
}

func (h Auth) blocked(c fiber.Ctx, email string) error {
	expires := h.Clock.Now().Add(5 * time.Minute)
	sealed, err := h.Sealer.Seal(blockedState{Email: email, Domain: domain.EmailDomain(email)}, expires)
	if err != nil {
		return err
	}
	h.Cookies.set(c, CookieBlocked, sealed, authPath, expires)
	return c.Redirect().Status(fiber.StatusFound).To(h.web("/signin/not-allowed"))
}

func (h Auth) Blocked(c fiber.Ctx) error {
	var st blockedState
	if err := h.Sealer.Open(c.Cookies(CookieBlocked), h.Clock.Now(), &st); err != nil {
		return domain.ErrNotFound
	}
	h.Cookies.clear(c, CookieBlocked, authPath)
	allowed, err := h.Service.AllowedDomains(c.Context())
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, fiber.Map{"email": st.Email, "domain": st.Domain, "allowedDomains": allowed})
}

func (h Auth) Demo(c fiber.Ctx) error {
	var in struct {
		Persona string `json:"persona"`
	}
	if err := bind(c, &in); err != nil {
		return err
	}
	res, err := h.Service.SignInDemo(c.Context(), in.Persona, h.Cookies.Meta(c))
	if err != nil {
		return err
	}
	h.Cookies.SetSession(c, res.Tokens)
	return Data(c, fiber.StatusOK, toMe(res.User))
}

func (h Auth) Refresh(c fiber.Ctx) error {
	res, err := h.Service.Refresh(c.Context(), c.Cookies(CookieRefresh), h.Cookies.Meta(c))
	if err != nil {
		h.Cookies.ClearSession(c)
		return err
	}
	h.Cookies.SetSession(c, res.Tokens)
	return c.SendStatus(fiber.StatusNoContent)
}

func (h Auth) Logout(c fiber.Ctx) error {
	if err := h.Service.Logout(c.Context(), c.Cookies(CookieRefresh)); err != nil {
		return err
	}
	h.Cookies.ClearSession(c)
	return c.SendStatus(fiber.StatusNoContent)
}

func (h Auth) LogoutAll(c fiber.Ctx) error {
	if err := h.Service.LogoutAll(c.Context(), ActorOf(c).UserID); err != nil {
		return err
	}
	h.Cookies.ClearSession(c)
	return c.SendStatus(fiber.StatusNoContent)
}
