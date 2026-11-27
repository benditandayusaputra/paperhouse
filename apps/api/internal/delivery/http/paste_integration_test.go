//go:build integration

package http

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

type fakeDrafter struct {
	inputs []string
	fail   bool
}

func (f *fakeDrafter) Model() string { return "fake-model" }

func (f *fakeDrafter) Draft(_ context.Context, redacted string) (domain.ModelDraft, error) {
	f.inputs = append(f.inputs, redacted)
	if f.fail {
		return domain.ModelDraft{}, errors.New("upstream down")
	}
	s := func(v string) *string { return &v }
	n := func(v int) *int { return &v }
	return domain.ModelDraft{
		Type:         domain.ModelField[string]{Value: s("assistant"), SourcePhrase: "research assistant"},
		Title:        domain.ModelField[string]{Value: s("Research assistant, software")},
		CreditRoles:  domain.ModelField[[]string]{Value: &[]string{"investigation", "software", "astrology"}},
		Skills:       domain.ModelField[[]string]{Value: &[]string{"Arduino", "Python basics"}},
		HoursPerWeek: domain.ModelField[int]{Value: n(4), SourcePhrase: "4 hours a week"},
		Slots:        domain.ModelField[int]{Value: n(1)},
		ApplyBy:      domain.ModelField[string]{Value: s("09-05")},
		StartDate:    domain.ModelField[string]{MissingReason: "The message has no start date"},
	}, nil
}

const sampleEnglish = "Looking for 1 research assistant (software) for our low-cost air quality sensor project. Arduino and basic Python needed. Around 4 hours a week for 6 weeks, onsite at the IoT lab. Apply by 5 Sept. DM Fajar 0812-3456-7890."

func TestPaste_F7_OnlyRedactedTextReachesTheModel(t *testing.T) {
	w := newWorld(t)
	res := w.owner.do("POST", "/api/v1/owner/projects/"+w.project+"/paste-drafts", map[string]any{"message": sampleEnglish})
	if res.status != 200 {
		t.Fatalf("draft: %d %v", res.status, res.body)
	}
	if got := w.h.drafter.inputs; len(got) != 1 || strings.Contains(got[0], "0812") || !strings.Contains(got[0], "Arduino") {
		t.Fatalf("model input: %v", got)
	}
	fields := data(res)["fields"].(map[string]any)
	roles := fields["creditRoles"].(map[string]any)
	hours := fields["hoursPerWeek"].(map[string]any)
	start := fields["startDate"].(map[string]any)
	if len(roles["value"].([]any)) != 2 || roles["aiDrafted"] != true || hours["value"] != float64(4) ||
		fields["applyBy"].(map[string]any)["value"] != "2027-09-05" || start["aiDrafted"] != false || start["missingReason"] == "" {
		t.Fatalf("fields: %v", fields)
	}
	if n := w.h.count(`SELECT count(*) FROM paste_drafts WHERE input_redacted NOT LIKE '%0812%' AND model = 'fake-model'`); n != 1 {
		t.Fatalf("stored drafts: %d", n)
	}
}

func TestPaste_F7_OtherOwnersProjectAndFailures(t *testing.T) {
	w := newWorld(t)
	other := w.h.signedIn("both")
	if res := other.do("POST", "/api/v1/owner/projects/"+w.project+"/paste-drafts", map[string]any{"message": "hi"}); res.status != 404 {
		t.Fatalf("other owner: %d", res.status)
	}
	if res := w.owner.do("POST", "/api/v1/owner/projects/"+w.project+"/paste-drafts", map[string]any{"message": "  "}); res.status != 422 {
		t.Fatalf("empty message: %d", res.status)
	}
	w.h.drafter.fail = true
	if res := w.owner.do("POST", "/api/v1/owner/projects/"+w.project+"/paste-drafts", map[string]any{"message": sampleEnglish}); res.status != 502 || errorCode(res) != "upstream_failed" {
		t.Fatalf("upstream failure: %d %v", res.status, res.body)
	}
}
