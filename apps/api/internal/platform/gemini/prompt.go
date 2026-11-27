package gemini

import (
	"strings"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

func SystemInstruction() string {
	keys := make([]string, len(domain.CreditRoles))
	for i, r := range domain.CreditRoles {
		keys[i] = r.Key
	}
	return "You extract one research need from an Indonesian or English recruitment message. " +
		"Return only fields present or clearly implied in the message. For each field give the exact source phrase. " +
		"Use these CRediT role keys only: " + strings.Join(keys, ", ") + ". " +
		"Leave a field empty and add a reason when the message does not say it. Never invent names, contacts or numbers. " +
		"Write the title and skills in English. Dates are MM-DD. The type is one of assistant, informant, funds, resources. " +
		"informantMode is one of online, onsite, both."
}
