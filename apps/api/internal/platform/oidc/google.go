package oidc

import (
	"context"
	"errors"
	"fmt"
	"sync"

	gooidc "github.com/coreos/go-oidc/v3/oidc"
	"golang.org/x/oauth2"
)

const googleIssuer = "https://accounts.google.com"

var ErrNotConfigured = errors.New("oidc: Google sign-in is not configured")

type Identity struct {
	Subject       string
	Email         string
	EmailVerified bool
	Name          string
}

type Google struct {
	clientID     string
	clientSecret string
	redirectURL  string

	once     sync.Once
	initErr  error
	config   oauth2.Config
	verifier *gooidc.IDTokenVerifier
}

func NewGoogle(clientID, clientSecret, redirectURL string) *Google {
	return &Google{clientID: clientID, clientSecret: clientSecret, redirectURL: redirectURL}
}

func (g *Google) init(ctx context.Context) error {
	if g.clientID == "" || g.clientSecret == "" {
		return ErrNotConfigured
	}
	g.once.Do(func() {
		provider, err := gooidc.NewProvider(ctx, googleIssuer)
		if err != nil {
			g.initErr = fmt.Errorf("oidc: discover Google: %w", err)
			return
		}
		g.config = oauth2.Config{
			ClientID:     g.clientID,
			ClientSecret: g.clientSecret,
			RedirectURL:  g.redirectURL,
			Endpoint:     provider.Endpoint(),
			Scopes:       []string{gooidc.ScopeOpenID, "email", "profile"},
		}
		g.verifier = provider.Verifier(&gooidc.Config{ClientID: g.clientID})
	})
	return g.initErr
}

func (g *Google) AuthURL(ctx context.Context, state, nonce, verifier string) (string, error) {
	if err := g.init(ctx); err != nil {
		return "", err
	}
	return g.config.AuthCodeURL(state,
		gooidc.Nonce(nonce),
		oauth2.S256ChallengeOption(verifier),
		oauth2.SetAuthURLParam("prompt", "select_account"),
	), nil
}

func (g *Google) Exchange(ctx context.Context, code, verifier, nonce string) (Identity, error) {
	if err := g.init(ctx); err != nil {
		return Identity{}, err
	}
	tok, err := g.config.Exchange(ctx, code, oauth2.VerifierOption(verifier))
	if err != nil {
		return Identity{}, fmt.Errorf("oidc: exchange code: %w", err)
	}
	rawID, ok := tok.Extra("id_token").(string)
	if !ok {
		return Identity{}, errors.New("oidc: no id_token in response")
	}
	idToken, err := g.verifier.Verify(ctx, rawID)
	if err != nil {
		return Identity{}, fmt.Errorf("oidc: verify id_token: %w", err)
	}
	if idToken.Nonce != nonce {
		return Identity{}, errors.New("oidc: nonce mismatch")
	}
	var claims struct {
		Email         string `json:"email"`
		EmailVerified bool   `json:"email_verified"`
		Name          string `json:"name"`
	}
	if err := idToken.Claims(&claims); err != nil {
		return Identity{}, fmt.Errorf("oidc: read claims: %w", err)
	}
	return Identity{Subject: idToken.Subject, Email: claims.Email, EmailVerified: claims.EmailVerified, Name: claims.Name}, nil
}
