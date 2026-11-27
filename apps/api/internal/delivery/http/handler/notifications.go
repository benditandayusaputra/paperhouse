package handler

import (
	"time"

	"github.com/gofiber/fiber/v3"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/notifications"
)

type Notifications struct {
	Service *notifications.Service
}

type notificationDTO struct {
	ID        string     `json:"id"`
	Kind      string     `json:"kind"`
	Tone      string     `json:"tone"`
	Title     string     `json:"title"`
	Body      string     `json:"body"`
	Link      string     `json:"link"`
	ReadAt    *time.Time `json:"readAt"`
	CreatedAt time.Time  `json:"createdAt"`
}

func (h Notifications) List(c fiber.Ctx) error {
	page := pageParams(c)
	p, err := h.Service.List(c.Context(), ActorOf(c), page)
	if err != nil {
		return err
	}
	out := make([]notificationDTO, len(p.Items))
	for i, n := range p.Items {
		out[i] = notificationDTO{ID: n.ID, Kind: n.Kind, Tone: n.Tone, Title: n.Title, Body: n.Body, Link: n.Link,
			ReadAt: utc(n.ReadAt), CreatedAt: n.CreatedAt.UTC()}
	}
	return c.JSON(fiber.Map{"data": out, "meta": fiber.Map{"page": page.Number, "pageSize": page.Size, "total": p.Total, "unread": p.Unread}})
}

func (h Notifications) MarkRead(c fiber.Ctx) error {
	var in struct {
		IDs []string `json:"ids"`
		All bool     `json:"all"`
	}
	if err := bind(c, &in); err != nil {
		return err
	}
	if len(in.IDs) > 100 {
		return domain.Validation(map[string]string{"ids": "Mark up to 100 at a time."})
	}
	for _, id := range in.IDs {
		if _, err := parseUUID(id); err != nil {
			return domain.Validation(map[string]string{"ids": "Unknown notification."})
		}
	}
	if err := h.Service.MarkRead(c.Context(), ActorOf(c), in.IDs, in.All); err != nil {
		return err
	}
	return c.SendStatus(fiber.StatusNoContent)
}
