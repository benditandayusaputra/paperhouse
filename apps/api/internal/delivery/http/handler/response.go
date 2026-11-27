package handler

import (
	"errors"
	"log/slog"

	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/requestid"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

type errorBody struct {
	Code      string            `json:"code"`
	Message   string            `json:"message"`
	Fields    map[string]string `json:"fields,omitempty"`
	RequestID string            `json:"requestId"`
}

var statusByCode = map[string]int{
	"bad_request":                      fiber.StatusBadRequest,
	"unauthenticated":                  fiber.StatusUnauthorized,
	"token_expired":                    fiber.StatusUnauthorized,
	"session_revoked":                  fiber.StatusUnauthorized,
	"forbidden":                        fiber.StatusForbidden,
	"csrf_failed":                      fiber.StatusForbidden,
	"domain_not_allowed":               fiber.StatusForbidden,
	"cannot_verify_own_entry":          fiber.StatusForbidden,
	"cannot_apply_own_project":         fiber.StatusForbidden,
	"portfolio_mode_never":             fiber.StatusForbidden,
	"feature_disabled":                 fiber.StatusForbidden,
	"not_found":                        fiber.StatusNotFound,
	"already_applied":                  fiber.StatusConflict,
	"entry_exists_for_week":            fiber.StatusConflict,
	"version_conflict":                 fiber.StatusConflict,
	"invalid_transition":               fiber.StatusConflict,
	"no_slots_left":                    fiber.StatusConflict,
	"file_too_large":                   fiber.StatusRequestEntityTooLarge,
	"unsupported_file_type":            fiber.StatusUnsupportedMediaType,
	"validation_failed":                fiber.StatusUnprocessableEntity,
	"project_has_no_needs":             fiber.StatusUnprocessableEntity,
	"agreement_not_active":             fiber.StatusUnprocessableEntity,
	"portfolio_empty":                  fiber.StatusUnprocessableEntity,
	"portfolio_has_unverified_entries": fiber.StatusUnprocessableEntity,
	"simulation_not_acknowledged":      fiber.StatusUnprocessableEntity,
	"rate_limited":                     fiber.StatusTooManyRequests,
	"upstream_failed":                  fiber.StatusBadGateway,
}

func Data(c fiber.Ctx, status int, data any) error {
	return c.Status(status).JSON(fiber.Map{"data": data})
}

func Fail(c fiber.Ctx, status int, code, message string) error {
	return failWith(c, status, errorBody{Code: code, Message: message})
}

func failWith(c fiber.Ctx, status int, body errorBody) error {
	body.RequestID = requestid.FromContext(c)
	return c.Status(status).JSON(fiber.Map{"error": body})
}

func ErrorHandler(c fiber.Ctx, err error) error {
	var de *domain.Error
	if errors.As(err, &de) {
		status, ok := statusByCode[de.Code]
		if !ok {
			status = fiber.StatusInternalServerError
		}
		return failWith(c, status, errorBody{Code: de.Code, Message: de.Message, Fields: de.Fields})
	}
	var fe *fiber.Error
	if errors.As(err, &fe) {
		switch fe.Code {
		case fiber.StatusNotFound:
			return Fail(c, fe.Code, "not_found", "We could not find that.")
		case fiber.StatusMethodNotAllowed, fiber.StatusBadRequest:
			return Fail(c, fiber.StatusBadRequest, "bad_request", "The request is not valid.")
		}
	}
	slog.ErrorContext(c.Context(), "unhandled error", "requestId", requestid.FromContext(c), "error", err)
	return Fail(c, fiber.StatusInternalServerError, "internal", "Something went wrong. Try again.")
}

func bind(c fiber.Ctx, out any) error {
	if err := c.Bind().JSON(out); err != nil {
		return domain.ErrBadRequest
	}
	return nil
}
