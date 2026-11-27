package handler

import (
	"bufio"
	"time"

	"github.com/gofiber/fiber/v3"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/realtime"
)

type NotificationStream struct {
	Hub       *realtime.Hub
	Heartbeat time.Duration
}

func (h NotificationStream) Stream(c fiber.Ctx) error {
	updates, cancel := h.Hub.Subscribe(ActorOf(c).UserID)
	heartbeat := h.Heartbeat
	if heartbeat <= 0 {
		heartbeat = 25 * time.Second
	}
	c.Set(fiber.HeaderContentType, "text/event-stream")
	c.Set(fiber.HeaderCacheControl, "no-cache, no-transform")
	c.Set(fiber.HeaderConnection, "keep-alive")
	c.Set("X-Accel-Buffering", "no")
	return c.SendStreamWriter(func(w *bufio.Writer) {
		defer cancel()
		ticker := time.NewTicker(heartbeat)
		defer ticker.Stop()
		send := func(chunk string) bool {
			if _, err := w.WriteString(chunk); err != nil {
				return false
			}
			return w.Flush() == nil
		}
		if !send("retry: 5000\nevent: ready\ndata: ok\n\n") {
			return
		}
		for {
			select {
			case <-h.Hub.Done():
				return
			case <-updates:
				if !send("event: notifications\ndata: changed\n\n") {
					return
				}
			case <-ticker.C:
				if !send(": keep-alive\n\n") {
					return
				}
			}
		}
	})
}
