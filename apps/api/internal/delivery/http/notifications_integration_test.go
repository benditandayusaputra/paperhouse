//go:build integration

package http

import (
	"context"
	"testing"
	"time"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/repository/postgres"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/notifications"
)

func TestNotifications_F10_ReturnedEntryShowsUpRightAway(t *testing.T) {
	w := newWorld(t)
	owner := data(w.owner.do("GET", "/api/v1/me", nil))
	if owner["unreadNotifications"] != float64(0) {
		t.Fatalf("owner starts clean: %v", owner["unreadNotifications"])
	}
	id := activeLogbook(t, w, w.nadia)
	if list := w.owner.do("GET", "/api/v1/notifications", nil); list.body["data"].([]any)[0].(map[string]any)["kind"] != "agreement_approved" {
		t.Fatalf("owner notifications: %v", list.body)
	}
	kinds := map[string]bool{}
	for _, n := range w.owner.do("GET", "/api/v1/notifications?pageSize=50", nil).body["data"].([]any) {
		kinds[n.(map[string]any)["kind"].(string)] = true
	}
	if !kinds["application_submitted"] {
		t.Fatalf("new applicant notification missing: %v", kinds)
	}

	entryID := data(w.nadia.do("POST", "/api/v1/student/agreements/"+id+"/entries", entryBody("2026-11-03", 360, true)))["id"].(string)
	w.owner.do("POST", "/api/v1/owner/entries/"+entryID+"/return", map[string]any{"note": "Please attach the cleaned CSV."})
	list := w.nadia.do("GET", "/api/v1/notifications", nil)
	first := list.body["data"].([]any)[0].(map[string]any)
	if first["kind"] != "entry_returned" || first["title"] != "Week 1 was returned" || first["link"] != "/student/logbook?entry="+entryID || first["readAt"] != nil {
		t.Fatalf("returned entry notification: %v", first)
	}
	unread := list.body["meta"].(map[string]any)["unread"].(float64)
	if unread < 3 || data(w.nadia.do("GET", "/api/v1/me", nil))["unreadNotifications"] != unread {
		t.Fatalf("unread count: %v", list.body["meta"])
	}
	if res := w.nadia.do("POST", "/api/v1/notifications/read", map[string]any{"ids": []string{first["id"].(string)}}); res.status != 204 {
		t.Fatalf("mark one read: %d", res.status)
	}
	if got := w.nadia.do("GET", "/api/v1/notifications", nil).body["meta"].(map[string]any)["unread"]; got != unread-1 {
		t.Fatalf("after marking one: %v", got)
	}
	w.nadia.do("POST", "/api/v1/notifications/read", map[string]any{"all": true})
	if got := data(w.nadia.do("GET", "/api/v1/me", nil))["unreadNotifications"]; got != float64(0) {
		t.Fatalf("after marking all: %v", got)
	}
	if n := w.h.count(`SELECT count(*) FROM notifications WHERE kind = 'application_status' AND title = 'Accepted for research assistant, survey fieldwork'`); n != 1 {
		t.Fatalf("acceptance notification: %d", n)
	}
	other := w.h.signedIn("both")
	if res := other.do("POST", "/api/v1/notifications/read", map[string]any{"all": true}); res.status != 204 {
		t.Fatal("marking own notifications")
	}
}

func TestNotifications_F10_LogDueReminderOncePerWeek(t *testing.T) {
	w := newWorld(t)
	id := activeLogbook(t, w, w.nadia)
	job := &notifications.Service{
		Repo: postgres.NewNotifications(w.h.pool), Agreements: postgres.NewAgreements(w.h.pool),
		Entries: postgres.NewLogbook(w.h.pool), Clock: w.h.clock,
	}
	ctx := context.Background()
	if sent, err := job.RunLogDue(ctx); err != nil || sent != 1 {
		t.Fatalf("first run: %d %v", sent, err)
	}
	if sent, _ := job.RunLogDue(ctx); sent != 0 {
		t.Fatalf("second run must not repeat: %d", sent)
	}
	if n := w.h.count(`SELECT count(*) FROM notifications WHERE kind = 'log_due' AND title = 'Week 4 log is due Friday'`); n != 1 {
		t.Fatalf("log due title: %d", n)
	}
	w.nadia.do("POST", "/api/v1/student/agreements/"+id+"/entries", entryBody("2026-11-24", 360, true))
	w.h.clock.Advance(7 * 24 * time.Hour)
	w.h.exec(`DELETE FROM notifications WHERE kind = 'log_due'`)
	w.nadia.do("POST", "/api/v1/auth/refresh", nil)
	w.nadia.do("POST", "/api/v1/student/agreements/"+id+"/entries", entryBody("2026-12-01", 360, true))
	if sent, _ := job.RunLogDue(ctx); sent != 0 {
		t.Fatalf("a submitted week needs no reminder: %d", sent)
	}
}
