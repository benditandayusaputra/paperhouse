package handler

import (
	"time"

	"github.com/gofiber/fiber/v3"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/token"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/account"
)

type Me struct {
	Service *account.Service
	Issuer  *token.Issuer
	Clock   clock.Clock
	Cookies Cookies
}

type capabilitiesDTO struct {
	Student bool `json:"student"`
	Owner   bool `json:"owner"`
	Admin   bool `json:"admin"`
}

type privacyDTO struct {
	PortfolioMode      string `json:"portfolioMode"`
	Discoverable       bool   `json:"discoverable"`
	EmailNotifications bool   `json:"emailNotifications"`
}

type meDTO struct {
	ID                  string          `json:"id"`
	Email               string          `json:"email"`
	Name                string          `json:"name"`
	Initials            string          `json:"initials"`
	Capabilities        capabilitiesDTO `json:"capabilities"`
	LastView            string          `json:"lastView"`
	Title               string          `json:"title,omitempty"`
	Program             string          `json:"program,omitempty"`
	Semester            int             `json:"semester,omitempty"`
	Faculty             string          `json:"faculty,omitempty"`
	Campus              string          `json:"campus,omitempty"`
	Bio                 string          `json:"bio,omitempty"`
	Skills              []string        `json:"skills"`
	Privacy             privacyDTO      `json:"privacy"`
	GoogleConnectedAt   *time.Time      `json:"googleConnectedAt,omitempty"`
	EmailDomain         string          `json:"emailDomain"`
	OnboardedAt         *time.Time      `json:"onboardedAt"`
	UnreadNotifications int             `json:"unreadNotifications"`
	AvatarURL           string          `json:"avatarUrl,omitempty"`
}

func toMe(u domain.User) meDTO {
	var googleAt *time.Time
	if u.GoogleSub != "" {
		at := u.CreatedAt.UTC()
		googleAt = &at
	}
	skills := u.Skills
	if skills == nil {
		skills = []string{}
	}
	return meDTO{
		ID: u.ID, Email: u.Email, Name: u.Name, Initials: u.Initials(),
		Capabilities: capabilitiesDTO{Student: u.Caps.Student, Owner: u.Caps.Owner, Admin: u.Caps.Admin},
		LastView:     u.LastView,
		Title:        u.Title, Program: u.Program, Semester: u.Semester, Faculty: u.Faculty, Campus: u.Campus, Bio: u.Bio,
		Skills:              skills,
		Privacy:             privacyDTO{PortfolioMode: u.Privacy.PortfolioMode, Discoverable: u.Privacy.Discoverable, EmailNotifications: u.Privacy.EmailNotifications},
		GoogleConnectedAt:   googleAt,
		EmailDomain:         u.EmailDomain,
		OnboardedAt:         u.OnboardedAt,
		UnreadNotifications: u.UnreadNotifications,
		AvatarURL:           avatarURL(u.AvatarFileID),
	}
}

func (h Me) Get(c fiber.Ctx) error {
	user, err := h.Service.Me(c.Context(), ActorOf(c).UserID)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, toMe(user))
}

type onboardingDTO struct {
	Role    string `json:"role"`
	Profile struct {
		Name     string   `json:"name"`
		Title    string   `json:"title"`
		Program  string   `json:"program"`
		Semester int      `json:"semester"`
		Faculty  string   `json:"faculty"`
		Bio      string   `json:"bio"`
		Skills   []string `json:"skills"`
	} `json:"profile"`
	Privacy struct {
		PortfolioMode      string `json:"portfolioMode"`
		Discoverable       bool   `json:"discoverable"`
		EmailNotifications *bool  `json:"emailNotifications"`
	} `json:"privacy"`
	SigningAcknowledged bool `json:"signingAcknowledged"`
}

func (h Me) Onboard(c fiber.Ctx) error {
	var in onboardingDTO
	if err := bind(c, &in); err != nil {
		return err
	}
	notify := in.Privacy.EmailNotifications == nil || *in.Privacy.EmailNotifications
	actor := ActorOf(c)
	user, err := h.Service.Onboard(c.Context(), actor.UserID, account.Onboarding{
		Role: in.Role,
		Profile: domain.Profile{
			Name: in.Profile.Name, Title: in.Profile.Title, Program: in.Profile.Program, Semester: in.Profile.Semester,
			Faculty: in.Profile.Faculty, Bio: in.Profile.Bio, Skills: in.Profile.Skills,
		},
		Privacy:             domain.Privacy{PortfolioMode: in.Privacy.PortfolioMode, Discoverable: in.Privacy.Discoverable, EmailNotifications: notify},
		SigningAcknowledged: in.SigningAcknowledged,
	})
	if err != nil {
		return err
	}
	now := h.Clock.Now()
	access, err := h.Issuer.Issue(user.ID, actor.SessionID, user.Caps.List(), now)
	if err != nil {
		return err
	}
	h.Cookies.SetAccess(c, access, now)
	return Data(c, fiber.StatusOK, toMe(user))
}

func (h Me) SetView(c fiber.Ctx) error {
	var in struct {
		View string `json:"view"`
	}
	if err := bind(c, &in); err != nil {
		return err
	}
	if err := h.Service.SetView(c.Context(), ActorOf(c).UserID, in.View); err != nil {
		return err
	}
	return c.SendStatus(fiber.StatusNoContent)
}

func (h Me) UpdateProfile(c fiber.Ctx) error {
	var in struct {
		Name     *string  `json:"name"`
		Title    *string  `json:"title"`
		Program  *string  `json:"program"`
		Semester *int     `json:"semester"`
		Faculty  *string  `json:"faculty"`
		Bio      *string  `json:"bio"`
		Skills   []string `json:"skills"`
	}
	if err := bind(c, &in); err != nil {
		return err
	}
	user, err := h.Service.UpdateProfile(c.Context(), ActorOf(c).UserID, account.ProfilePatch{
		Name: in.Name, Title: in.Title, Program: in.Program, Semester: in.Semester, Faculty: in.Faculty, Bio: in.Bio, Skills: in.Skills,
	})
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, toMe(user))
}

func (h Me) UpdatePrivacy(c fiber.Ctx) error {
	var in struct {
		PortfolioMode      *string `json:"portfolioMode"`
		Discoverable       *bool   `json:"discoverable"`
		EmailNotifications *bool   `json:"emailNotifications"`
	}
	if err := bind(c, &in); err != nil {
		return err
	}
	user, err := h.Service.UpdatePrivacy(c.Context(), ActorOf(c).UserID, account.PrivacyPatch{
		PortfolioMode: in.PortfolioMode, Discoverable: in.Discoverable, EmailNotifications: in.EmailNotifications,
	})
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, toMe(user))
}

func (h Me) RequestDeletion(c fiber.Ctx) error {
	if err := h.Service.RequestDeletion(c.Context(), ActorOf(c).UserID); err != nil {
		return err
	}
	return c.SendStatus(fiber.StatusAccepted)
}

func avatarURL(fileID string) string {
	if fileID == "" {
		return ""
	}
	return "/api/v1/files/" + fileID
}

func (h Me) SetAvatar(c fiber.Ctx) error {
	var in struct {
		FileID string `json:"fileId"`
	}
	if err := bind(c, &in); err != nil {
		return err
	}
	id, err := parseUUID(in.FileID)
	if err != nil {
		return domain.Validation(map[string]string{"fileId": "Upload a PNG, JPG or WebP photo first."})
	}
	user, err := h.Service.SetAvatar(c.Context(), ActorOf(c).UserID, id)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, toMe(user))
}

func (h Me) RemoveAvatar(c fiber.Ctx) error {
	user, err := h.Service.SetAvatar(c.Context(), ActorOf(c).UserID, "")
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, toMe(user))
}
