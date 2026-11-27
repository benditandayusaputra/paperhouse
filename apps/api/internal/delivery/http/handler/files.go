package handler

import (
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v3"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/files"
)

type Files struct {
	Service *files.Service
}

type fileMetaDTO struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	SizeBytes int64  `json:"sizeBytes"`
	Mime      string `json:"mime"`
}

func toFileMeta(f domain.File) fileMetaDTO {
	return fileMetaDTO{ID: f.ID, Name: f.Name, SizeBytes: f.SizeBytes, Mime: f.Mime}
}

func (h Files) Upload(c fiber.Ctx) error {
	header, err := c.FormFile("file")
	if err != nil {
		return domain.Validation(map[string]string{"file": "Choose a file."})
	}
	f, err := header.Open()
	if err != nil {
		return err
	}
	defer f.Close()
	data, err := files.ReadLimited(f, int64(h.Service.MaxUploadMB)<<20)
	if err != nil {
		return err
	}
	meta, err := h.Service.Upload(c.Context(), ActorOf(c), c.FormValue("purpose"), header.Filename, data)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusCreated, toFileMeta(meta))
}

func (h Files) Download(c fiber.Ctx) error {
	id, err := idParam(c, "fileId")
	if err != nil {
		return err
	}
	f, body, err := h.Service.Open(c.Context(), ActorOf(c), id)
	if err != nil {
		return err
	}
	name := strings.NewReplacer(`"`, "", "\\", "", "\r", "", "\n", "").Replace(f.Name)
	c.Set(fiber.HeaderContentType, f.Mime)
	c.Set(fiber.HeaderContentDisposition, `attachment; filename="`+name+`"`)
	c.Set(fiber.HeaderXContentTypeOptions, "nosniff")
	c.Set(fiber.HeaderContentSecurityPolicy, "sandbox")
	c.Set(fiber.HeaderContentLength, strconv.FormatInt(f.SizeBytes, 10))
	return c.SendStream(body)
}
