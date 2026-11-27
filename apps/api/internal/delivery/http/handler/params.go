package handler

import (
	"regexp"
	"strconv"
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase"
)

var slugPattern = regexp.MustCompile(`^[a-z0-9-]{3,80}$`)

func idParam(c fiber.Ctx, name string) (string, error) {
	id, err := uuid.Parse(c.Params(name))
	if err != nil {
		return "", domain.ErrNotFound
	}
	return id.String(), nil
}

func slugParam(c fiber.Ctx) (string, error) {
	slug := c.Params("slug")
	if !slugPattern.MatchString(slug) {
		return "", domain.ErrNotFound
	}
	return slug, nil
}

func pageParams(c fiber.Ctx) usecase.Page {
	number, _ := strconv.Atoi(c.Query("page"))
	size, _ := strconv.Atoi(c.Query("pageSize"))
	return usecase.NewPage(number, size)
}

func parseDate(value *string, field string, fields map[string]string) *time.Time {
	if value == nil || *value == "" {
		return nil
	}
	t, err := time.Parse(domain.DateLayout, *value)
	if err != nil {
		fields[field] = "Use a date like 2026-12-31."
		return nil
	}
	return &t
}

func formatDate(t *time.Time) string {
	if t == nil {
		return ""
	}
	return t.Format(domain.DateLayout)
}

type pageMeta struct {
	Page     int `json:"page"`
	PageSize int `json:"pageSize"`
	Total    int `json:"total"`
}

func List(c fiber.Ctx, data any, page usecase.Page, total int) error {
	return c.Status(fiber.StatusOK).JSON(fiber.Map{"data": data, "meta": pageMeta{Page: page.Number, PageSize: page.Size, Total: total}})
}

func parseUUID(s string) (string, error) {
	id, err := uuid.Parse(s)
	if err != nil {
		return "", err
	}
	return id.String(), nil
}
