package realtime

import "testing"

func TestHub_F10_PublishReachesOnlyThatUserAndCoalesces(t *testing.T) {
	h := NewHub()
	a, cancelA := h.Subscribe("a")
	b, cancelB := h.Subscribe("b")
	defer cancelB()
	h.Publish("a")
	h.Publish("a")
	select {
	case <-a:
	default:
		t.Fatal("user a got nothing")
	}
	select {
	case <-a:
		t.Fatal("two publishes should coalesce into one wake-up")
	default:
	}
	select {
	case <-b:
		t.Fatal("user b woke up for user a")
	default:
	}
	cancelA()
	h.Publish("a")
	if len(h.subs) != 1 {
		t.Fatalf("subscriptions after cancel: %d", len(h.subs))
	}
}

func TestHub_F10_CloseEndsEveryStream(t *testing.T) {
	h := NewHub()
	select {
	case <-h.Done():
		t.Fatal("done before close")
	default:
	}
	h.Close()
	h.Close()
	select {
	case <-h.Done():
	default:
		t.Fatal("close did not signal done")
	}
}
