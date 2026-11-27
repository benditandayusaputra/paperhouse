package domain

import (
	"regexp"
	"slices"
	"strings"
	"time"
)

const (
	AudienceStudents = "students"
	AudienceStaff    = "staff"

	AuditDomainAdded       = "domain_added"
	AuditDomainRemoved     = "domain_removed"
	AuditDeletionRequested = "account_deletion_requested"
)

var AuditActions = []string{
	"sign_in", "sign_in_blocked", "verified", "returned", "signed", "revoked", "edited", "approved",
	"change_requested", AuditDomainAdded, AuditDomainRemoved, AuditDeletionRequested,
	"consent_given", "consent_withdrawn", "pledge_simulated",
}

var domainPattern = regexp.MustCompile(`^[a-z0-9.-]+\.[a-z]{2,}$`)

type CampusDomain struct {
	Domain    string
	Audience  string
	AddedBy   string
	UserCount int
	CreatedAt time.Time
}

type BlockedDomain struct {
	Domain   string
	Attempts int
	LastDay  time.Time
}

type AdminUser struct {
	ID                string
	Name              string
	Email             string
	Caps              Capabilities
	DeletionRequested bool
	AvatarFileID      string
	CreatedAt         time.Time
}

type AuditRecord struct {
	ID int64
	At time.Time
	AuditEvent
}

type AuditFilter struct {
	Actions []string
	ActorID string
	From    *time.Time
	To      *time.Time
	Query   string
}

func NormalizeCampusDomain(domain, audience string) (CampusDomain, map[string]string) {
	fields := map[string]string{}
	d := strings.TrimPrefix(strings.ToLower(strings.TrimSpace(domain)), "@")
	if len(d) > 253 || !domainPattern.MatchString(d) || strings.Contains(d, "..") || strings.HasPrefix(d, ".") || strings.HasPrefix(d, "-") {
		fields["domain"] = "Enter a domain like student.university.ac.id."
	}
	if audience != AudienceStudents && audience != AudienceStaff {
		fields["audience"] = "Choose students or staff."
	}
	return CampusDomain{Domain: d, Audience: audience}, fields
}

func ValidAuditActions(actions []string) bool {
	for _, a := range actions {
		if !slices.Contains(AuditActions, a) {
			return false
		}
	}
	return true
}
