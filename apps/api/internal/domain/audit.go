package domain

const (
	AuditSignIn        = "sign_in"
	AuditSignInBlocked = "sign_in_blocked"
)

type AuditEvent struct {
	ActorID      string
	ActorLabel   string
	Action       string
	SubjectType  string
	SubjectID    string
	SubjectLabel string
	Hash         string
	Meta         map[string]any
}
