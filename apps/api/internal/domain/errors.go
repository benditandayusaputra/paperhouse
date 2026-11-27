package domain

type Error struct {
	Code    string
	Message string
	Fields  map[string]string
}

func (e *Error) Error() string { return e.Code + ": " + e.Message }

func (e *Error) Is(target error) bool {
	t, ok := target.(*Error)
	return ok && t.Code == e.Code
}

var (
	ErrUnauthenticated   = &Error{Code: "unauthenticated", Message: "Sign in to continue."}
	ErrTokenExpired      = &Error{Code: "token_expired", Message: "Your session needs a refresh."}
	ErrSessionRevoked    = &Error{Code: "session_revoked", Message: "Your session ended. Sign in again."}
	ErrForbidden         = &Error{Code: "forbidden", Message: "You do not have access to this."}
	ErrCSRF              = &Error{Code: "csrf_failed", Message: "Refresh the page and try again."}
	ErrDomainNotAllowed  = &Error{Code: "domain_not_allowed", Message: "This email domain cannot sign in."}
	ErrFeatureDisabled   = &Error{Code: "feature_disabled", Message: "This feature is turned off."}
	ErrNotFound          = &Error{Code: "not_found", Message: "We could not find that."}
	ErrInvalidTransition = &Error{Code: "invalid_transition", Message: "This action is not possible right now."}
	ErrBadRequest        = &Error{Code: "bad_request", Message: "The request is not valid."}
)

func Validation(fields map[string]string) *Error {
	return &Error{Code: "validation_failed", Message: "Check the highlighted fields.", Fields: fields}
}
