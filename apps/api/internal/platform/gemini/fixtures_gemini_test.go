//go:build gemini

package gemini

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

func TestFixtures_F7_FourOfFiveSampleMessagesDraftCorrectly(t *testing.T) {
	key := os.Getenv("GEMINI_API_KEY")
	if key == "" {
		t.Skip("GEMINI_API_KEY is not set")
	}
	model := os.Getenv("GEMINI_MODEL")
	if model == "" {
		model = "gemini-flash-latest"
	}
	client, err := New(context.Background(), key, model)
	if err != nil {
		t.Fatal(err)
	}
	inputs, _ := filepath.Glob("../../../testdata/paste/*.txt")
	today := time.Date(2026, 8, 1, 0, 0, 0, 0, time.UTC)
	correct := 0
	for _, path := range inputs {
		message, _ := os.ReadFile(path)
		raw, _ := os.ReadFile(strings.TrimSuffix(path, ".txt") + ".json")
		var want map[string]any
		if err := json.Unmarshal(raw, &want); err != nil {
			t.Fatal(err)
		}
		draft, err := client.Draft(context.Background(), domain.RedactMessage(string(message)))
		if err != nil {
			t.Logf("%s: %v", filepath.Base(path), err)
			continue
		}
		got := domain.NormalizeDraft(draft, today)
		var wrong []string
		for field, expected := range want {
			value := got[field].Value
			switch e := expected.(type) {
			case nil:
				if value != nil {
					wrong = append(wrong, field)
				}
			case float64:
				if value != int(e) {
					wrong = append(wrong, fmt.Sprintf("%s=%v", field, value))
				}
			case string:
				v, _ := value.(string)
				if strings.Count(e, "-") == 1 {
					e = "2026-" + e
				}
				if !strings.EqualFold(v, e) {
					wrong = append(wrong, fmt.Sprintf("%s=%v", field, value))
				}
			case []any:
				v, _ := value.([]string)
				for _, r := range e {
					if !slices.Contains(v, r.(string)) {
						wrong = append(wrong, fmt.Sprintf("%s=%v", field, value))
						break
					}
				}
			}
		}
		if len(wrong) == 0 {
			correct++
		}
		t.Logf("%s: wrong %v", filepath.Base(path), wrong)
	}
	if correct < 4 {
		t.Fatalf("%d of %d sample messages drafted correctly, want at least 4", correct, len(inputs))
	}
}
