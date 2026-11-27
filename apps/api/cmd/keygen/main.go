package main

import (
	"encoding/base64"
	"flag"
	"fmt"
	"os"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/signer"
)

func main() {
	out := flag.String("out", ".keys", "directory for the private seeds")
	flag.Parse()
	if err := signer.WriteNewSeeds(*out); err != nil {
		fmt.Fprintln(os.Stderr, "keygen:", err)
		os.Exit(1)
	}
	s, err := signer.Load(*out)
	if err != nil {
		fmt.Fprintln(os.Stderr, "keygen:", err)
		os.Exit(1)
	}
	fmt.Printf("Seeds written to %s (mode 0400). Never commit them.\n\n", *out)
	for _, k := range s.PublicKeys() {
		fmt.Printf("%s\n  keyId       %s\n  fingerprint %s\n  publicKey   %s\n\n",
			k.Algorithm, k.KeyID, k.Fingerprint, base64.StdEncoding.EncodeToString(k.Bytes))
	}
}
