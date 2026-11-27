package http

import (
	"log/slog"
	"strconv"
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/limiter"
	"github.com/gofiber/fiber/v3/middleware/recover"
	"github.com/gofiber/fiber/v3/middleware/requestid"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/config"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/delivery/http/handler"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/delivery/http/middleware"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/realtime"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/token"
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

type Deps struct {
	Config          config.Config
	Logger          *slog.Logger
	Clock           clock.Clock
	ReadinessChecks []handler.ReadinessCheck
	Keys            handler.KeyLister
	Issuer          *token.Issuer
	Sealer          *token.Sealer
	Google          handler.IdentityProvider
	Auth            *auth.Service
	Account         *account.Service
	Projects        *projects.Service
	Reference       handler.ReferenceSource
	Applications    *applications.Service
	Files           *files.Service
	Agreements      *agreements.Service
	Logbook         *logbook.Service
	Portfolio       *portfolio.Service
	Notifications   *notifications.Service
	Admin           *admin.Service
	Funding         *funding.Service
	Consent         *consent.Service
	Paste           *paste.Service
	Hub             *realtime.Hub
}

func NewRouter(deps Deps) *fiber.App {
	app := fiber.New(fiber.Config{
		AppName:          "paperhouse-api",
		ErrorHandler:     handler.ErrorHandler,
		ProxyHeader:      fiber.HeaderXForwardedFor,
		TrustProxy:       true,
		TrustProxyConfig: fiber.TrustProxyConfig{Private: true, Loopback: true},
		BodyLimit:        (max(deps.Config.MaxUploadMB, 1) + 1) << 20,
	})
	app.Use(requestid.New())
	app.Use(middleware.Logging(deps.Logger))
	app.Use(recover.New())

	cookies := handler.Cookies{Secure: deps.Config.CookieSecure, IPSalt: deps.Config.IPHashSalt, SessionTTL: deps.Config.RefreshTokenTTL}
	system := handler.System{Config: deps.Config, Checks: deps.ReadinessChecks}
	public := handler.Public{Keys: deps.Keys}
	authH := handler.Auth{
		Service: deps.Auth, Google: deps.Google, Sealer: deps.Sealer, Clock: deps.Clock,
		Cookies: cookies, AppBaseURL: deps.Config.AppBaseURL,
	}
	meH := handler.Me{Service: deps.Account, Issuer: deps.Issuer, Clock: deps.Clock, Cookies: cookies}

	v1 := app.Group("/api/v1", middleware.CSRF(deps.Config.CookieSecure))
	v1.Get("/healthz", system.Healthz)
	v1.Get("/readyz", system.Readyz)
	v1.Get("/config", system.PublicConfig)
	v1.Get("/public/keys", public.SigningKeys)

	signIn := rateLimit(deps.Config.RateLimitAuthPerMin)
	v1.Get("/auth/google/start", signIn, authH.GoogleStart)
	v1.Get("/auth/google/callback", signIn, authH.GoogleCallback)
	v1.Post("/auth/demo", signIn, authH.Demo)
	v1.Get("/auth/blocked", authH.Blocked)
	v1.Post("/auth/refresh", authH.Refresh)
	v1.Post("/auth/logout", authH.Logout)

	signedIn := middleware.Authenticate(deps.Issuer, deps.Clock)
	v1.Post("/auth/logout-all", signedIn, authH.LogoutAll)
	v1.Get("/me", signedIn, meH.Get)
	v1.Post("/me/onboarding", signedIn, meH.Onboard)
	v1.Patch("/me/view", signedIn, meH.SetView)
	v1.Patch("/me/profile", signedIn, meH.UpdateProfile)
	v1.Patch("/me/privacy", signedIn, meH.UpdatePrivacy)
	v1.Post("/me/deletion-request", signedIn, meH.RequestDeletion)
	v1.Put("/me/avatar", signedIn, meH.SetAvatar)
	v1.Delete("/me/avatar", signedIn, meH.RemoveAvatar)

	notificationsH := handler.Notifications{Service: deps.Notifications}
	v1.Get("/notifications", signedIn, notificationsH.List)
	v1.Post("/notifications/read", signedIn, notificationsH.MarkRead)
	if deps.Hub != nil {
		v1.Get("/notifications/stream", signedIn, handler.NotificationStream{Hub: deps.Hub}.Stream)
	}

	ref := handler.Reference{Source: deps.Reference}
	v1.Get("/reference/credit-roles", ref.CreditRoles)
	v1.Get("/reference/skills", signedIn, ref.Skills)
	v1.Get("/reference/programs", signedIn, ref.Programs)

	projectsH := handler.Projects{Service: deps.Projects, Files: deps.Files}
	portfolioH := handler.Portfolio{Service: deps.Portfolio}
	publicLimit := rateLimit(max(deps.Config.RateLimitPublicPerMin, 1))
	v1.Get("/public/projects/:slug", publicLimit, projectsH.Public)
	v1.Get("/public/projects/:slug/cover", publicLimit, projectsH.PublicCover)
	v1.Get("/public/portfolios/:slug", publicLimit, portfolioH.Public)
	v1.Get("/public/portfolios/:slug/qr.svg", publicLimit, portfolioH.PublicQRSVG)
	v1.Get("/public/verify/:slug", publicLimit, portfolioH.Verify)

	appsH := handler.Applications{Service: deps.Applications}
	asStudent := middleware.RequireCap(domain.CapStudent)
	v1.Get("/needs", signedIn, asStudent, appsH.Explore)
	v1.Post("/needs/:needId/applications", signedIn, asStudent, appsH.Apply)
	agreementsH := handler.Agreements{Service: deps.Agreements, Clock: deps.Clock}
	v1.Get("/agreements", signedIn, agreementsH.List)
	v1.Get("/agreements/:agreementId", signedIn, agreementsH.Get)

	student := v1.Group("/student", signedIn, asStudent)
	student.Post("/agreements/:agreementId/approve", agreementsH.Approve)
	student.Post("/agreements/:agreementId/request-change", agreementsH.RequestChange)

	logbookH := handler.Logbook{Service: deps.Logbook}
	v1.Get("/entries/:entryId", signedIn, logbookH.Get)
	student.Get("/agreements/:agreementId/entries", logbookH.List)
	student.Post("/agreements/:agreementId/entries", logbookH.Create)
	student.Patch("/entries/:entryId", logbookH.Update)
	student.Delete("/entries/:entryId", logbookH.Delete)
	student.Post("/entries/:entryId/submit", logbookH.Submit)
	student.Get("/portfolio", portfolioH.Get)
	student.Put("/portfolio/public-entries", portfolioH.SetPublicEntries)
	student.Post("/portfolio/sign", portfolioH.Sign)
	student.Post("/portfolio/revoke", portfolioH.Revoke)
	student.Get("/portfolio/qr.png", portfolioH.QRPNG)
	student.Get("/portfolio/qr.svg", portfolioH.QRSVG)
	student.Get("/projects/:slug", appsH.StudentProject)
	student.Get("/applications", appsH.Mine)
	student.Post("/applications/:applicationId/withdraw", appsH.Withdraw)

	filesH := handler.Files{Service: deps.Files}
	v1.Post("/files", signedIn, uploadLimit(), filesH.Upload)
	v1.Get("/files/:fileId", signedIn, filesH.Download)

	owner := v1.Group("/owner", signedIn, middleware.RequireCap(domain.CapOwner))
	owner.Get("/dashboard", projectsH.Dashboard)
	owner.Put("/agreements/:agreementId/draft", agreementsH.SaveDraft)
	owner.Post("/agreements/:agreementId/send", agreementsH.Send)
	owner.Get("/verify-queue", logbookH.Queue)
	owner.Post("/entries/bulk-verify", logbookH.BulkVerify)
	owner.Post("/entries/:entryId/verify", logbookH.Verify)
	owner.Post("/entries/:entryId/return", logbookH.Return)
	owner.Get("/projects", projectsH.List)
	owner.Post("/projects", projectsH.Create)
	owner.Get("/projects/:projectId", projectsH.Get)
	owner.Patch("/projects/:projectId", projectsH.Update)
	owner.Put("/projects/:projectId/cover", projectsH.SetCover)
	owner.Delete("/projects/:projectId/cover", projectsH.RemoveCover)
	owner.Delete("/projects/:projectId", projectsH.Delete)
	owner.Post("/projects/:projectId/publish", projectsH.Publish)
	owner.Post("/projects/:projectId/status", projectsH.Status)
	owner.Post("/projects/:projectId/needs", projectsH.AddNeed)
	owner.Patch("/needs/:needId", projectsH.UpdateNeed)
	owner.Delete("/needs/:needId", projectsH.DeleteNeed)
	owner.Get("/needs/:needId/applications", appsH.Applicants)
	owner.Post("/applications/bulk-decision", appsH.BulkDecide)
	owner.Get("/applications/:applicationId", appsH.Applicant)
	owner.Post("/applications/:applicationId/decision", appsH.Decide)

	adminH := handler.Admin{Service: deps.Admin, Clock: deps.Clock}
	adminG := v1.Group("/admin", signedIn, middleware.RequireCap(domain.CapAdmin))
	adminG.Get("/domains", adminH.Domains)
	adminG.Post("/domains", adminH.AddDomain)
	adminG.Delete("/domains/:domain", adminH.RemoveDomain)
	adminG.Get("/blocked-signins", adminH.Blocked)
	adminG.Get("/users", adminH.Users)
	adminG.Get("/audit", adminH.Audit)
	adminG.Get("/audit.csv", adminH.AuditCSV)

	fundingH := handler.Funding{Service: deps.Funding, Cookies: cookies}
	fundingOn := middleware.RequireFeature(deps.Config.Features.Funding)
	owner.Get("/projects/:projectId/funding-goals", fundingOn, fundingH.Goals)
	owner.Post("/projects/:projectId/funding-goals", fundingOn, fundingH.CreateGoal)
	owner.Patch("/funding-goals/:goalId", fundingOn, fundingH.UpdateGoal)
	owner.Get("/funding-goals/:goalId/pledges", fundingOn, fundingH.Pledges)
	v1.Get("/public/funding-goals/:goalId", fundingOn, publicLimit, fundingH.PublicGoal)
	v1.Post("/public/funding-goals/:goalId/pledges", fundingOn, ipLimit(5, 10*time.Minute, "pledge"), fundingH.Pledge)

	consentH := handler.Consent{Service: deps.Consent, Clock: deps.Clock}
	consentOn := middleware.RequireFeature(deps.Config.Features.Consent)
	owner.Get("/projects/:projectId/sessions", consentOn, consentH.Sessions)
	owner.Post("/projects/:projectId/sessions", consentOn, consentH.CreateSession)
	owner.Patch("/sessions/:sessionId", consentOn, consentH.UpdateSession)
	owner.Get("/projects/:projectId/consents", consentOn, consentH.Consents)
	owner.Get("/projects/:projectId/consents.csv", consentOn, consentH.ConsentsCSV)
	v1.Get("/public/sessions/:slug", consentOn, publicLimit, consentH.PublicSession)
	v1.Post("/public/sessions/:slug/consents", consentOn, ipLimit(5, 10*time.Minute, "consent"), consentH.Give)
	v1.Get("/public/consents/:token", consentOn, publicLimit, consentH.Receipt)
	v1.Post("/public/consents/:token/withdraw", consentOn, publicLimit, consentH.Withdraw)

	pasteH := handler.Paste{Service: deps.Paste}
	owner.Post("/projects/:projectId/paste-drafts", middleware.RequireFeature(deps.Config.Features.PasteToPost), userLimit(10, time.Hour, "paste"), pasteH.Draft)
	return app
}

func uploadLimit() fiber.Handler {
	return limiter.New(limiter.Config{
		Max:          20,
		Expiration:   time.Hour,
		KeyGenerator: func(c fiber.Ctx) string { return "upload:" + handler.ActorOf(c).UserID },
		LimitReached: func(c fiber.Ctx) error {
			c.Set(fiber.HeaderRetryAfter, "3600")
			return &domain.Error{Code: "rate_limited", Message: "Too many uploads. Try again later."}
		},
	})
}

func ipLimit(max int, window time.Duration, scope string) fiber.Handler {
	return limiter.New(limiter.Config{
		Max:          max,
		Expiration:   window,
		KeyGenerator: func(c fiber.Ctx) string { return scope + ":" + c.IP() },
		LimitReached: func(c fiber.Ctx) error {
			c.Set(fiber.HeaderRetryAfter, strconv.Itoa(int(window.Seconds())))
			return &domain.Error{Code: "rate_limited", Message: "Too many attempts. Wait a few minutes and try again."}
		},
	})
}

func userLimit(max int, window time.Duration, scope string) fiber.Handler {
	return limiter.New(limiter.Config{
		Max:          max,
		Expiration:   window,
		KeyGenerator: func(c fiber.Ctx) string { return scope + ":" + handler.ActorOf(c).UserID },
		LimitReached: func(c fiber.Ctx) error {
			c.Set(fiber.HeaderRetryAfter, strconv.Itoa(int(window.Seconds())))
			return &domain.Error{Code: "rate_limited", Message: "Too many drafts. Try again later."}
		},
	})
}

func rateLimit(perMinute int) fiber.Handler {
	return limiter.New(limiter.Config{
		Max:        perMinute,
		Expiration: time.Minute,
		LimitReached: func(c fiber.Ctx) error {
			c.Set(fiber.HeaderRetryAfter, "60")
			return &domain.Error{Code: "rate_limited", Message: "Too many attempts. Wait a minute and try again."}
		},
	})
}
