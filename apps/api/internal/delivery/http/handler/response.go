package handler

import (
	"errors"

	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/requestid"
)

type errorBody struct {
	Code      string            `json:"code"`
	Message   string            `json:"message"`
	Fields    map[string]string `json:"fields,omitempty"`
	RequestID string            `json:"requestId"`
}

func Data(c fiber.Ctx, status int, data any) error {
	return c.Status(status).JSON(fiber.Map{"data": data})
}

func Fail(c fiber.Ctx, status int, code, message string) error {
	return c.Status(status).JSON(fiber.Map{"error": errorBody{
		Code:      code,
		Message:   message,
		RequestID: requestid.FromContext(c),
	}})
}

func ErrorHandler(c fiber.Ctx, err error) error {
	var fe *fiber.Error
	if errors.As(err, &fe) {
		switch fe.Code {
		case fiber.StatusNotFound:
			return Fail(c, fe.Code, "not_found", "We could not find that.")
		case fiber.StatusMethodNotAllowed, fiber.StatusBadRequest:
			return Fail(c, fiber.StatusBadRequest, "bad_request", "The request is not valid.")
		}
	}
	return Fail(c, fiber.StatusInternalServerError, "internal", "Something went wrong. Try again.")
}
