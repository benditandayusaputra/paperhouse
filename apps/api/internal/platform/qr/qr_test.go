package qr

import (
	"bytes"
	"strings"
	"testing"
)

func TestQR_F6_6_EncodesTheVerifyURL(t *testing.T) {
	png, err := PNG("https://paperhouse.example/verify/nadia-putri-7f3k9q", 512)
	if err != nil || !bytes.HasPrefix(png, []byte("\x89PNG")) {
		t.Fatalf("png: %v", err)
	}
	svg, err := SVG("https://paperhouse.example/verify/nadia-putri-7f3k9q")
	if err != nil || !strings.HasPrefix(svg, "<svg") || !strings.Contains(svg, "h1v1h-1z") {
		t.Fatalf("svg: %v", err)
	}
}
