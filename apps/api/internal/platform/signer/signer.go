package signer

import (
	"crypto/ed25519"
	"crypto/mldsa"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

const (
	AlgEd25519   = "ed25519"
	AlgMLDSA65   = "ml-dsa-65"
	SeedSize     = 32
	mldsaContext = "paperhouse-v1"
	ed25519File  = "ed25519.seed"
	mldsaFile    = "mldsa65.seed"
)

var (
	ErrUnknownKind  = errors.New("signer: unknown payload kind")
	ErrUnknownKey   = errors.New("signer: unknown key id")
	ErrInvalid      = errors.New("signer: signature does not verify")
	kinds           = map[string]bool{"portfolio": true, "entry": true, "agreement": true}
	mldsaParams     = mldsa.MLDSA65()
	mldsaSignOption = &mldsa.Options{Context: mldsaContext}
)

type PublicKey struct {
	KeyID       string
	Algorithm   string
	Bytes       []byte
	Fingerprint string
}

type Signature struct {
	KeyIDEd25519 string
	Ed25519      []byte
	KeyIDMLDSA   string
	MLDSA        []byte
}

type Signer struct {
	ed    ed25519.PrivateKey
	ml    *mldsa.PrivateKey
	edPub PublicKey
	mlPub PublicKey
}

func New(ed25519Seed, mldsaSeed []byte) (*Signer, error) {
	if len(ed25519Seed) != SeedSize || len(mldsaSeed) != SeedSize {
		return nil, fmt.Errorf("signer: seeds must be %d bytes", SeedSize)
	}
	ml, err := mldsa.NewPrivateKey(mldsaParams, mldsaSeed)
	if err != nil {
		return nil, fmt.Errorf("signer: ml-dsa key: %w", err)
	}
	ed := ed25519.NewKeyFromSeed(ed25519Seed)
	return &Signer{
		ed:    ed,
		ml:    ml,
		edPub: NewPublicKey(AlgEd25519, ed.Public().(ed25519.PublicKey)),
		mlPub: NewPublicKey(AlgMLDSA65, ml.PublicKey().Bytes()),
	}, nil
}

func Load(dir string) (*Signer, error) {
	edSeed, err := os.ReadFile(filepath.Join(dir, ed25519File))
	if err != nil {
		return nil, fmt.Errorf("signer: read %s (run make keygen): %w", ed25519File, err)
	}
	mlSeed, err := os.ReadFile(filepath.Join(dir, mldsaFile))
	if err != nil {
		return nil, fmt.Errorf("signer: read %s (run make keygen): %w", mldsaFile, err)
	}
	return New(edSeed, mlSeed)
}

func WriteNewSeeds(dir string) error {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return err
	}
	for _, name := range []string{ed25519File, mldsaFile} {
		seed := make([]byte, SeedSize)
		if _, err := rand.Read(seed); err != nil {
			return err
		}
		f, err := os.OpenFile(filepath.Join(dir, name), os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o400)
		if err != nil {
			return fmt.Errorf("signer: %s: %w", name, err)
		}
		_, werr := f.Write(seed)
		if cerr := f.Close(); werr == nil {
			werr = cerr
		}
		if werr != nil {
			return werr
		}
	}
	return nil
}

func NewPublicKey(algorithm string, key []byte) PublicKey {
	sum := sha256.Sum256(key)
	pairs := make([]string, 16)
	for i, b := range sum[:16] {
		pairs[i] = fmt.Sprintf("%02X", b)
	}
	return PublicKey{
		KeyID:       hex.EncodeToString(sum[:8]),
		Algorithm:   algorithm,
		Bytes:       key,
		Fingerprint: strings.Join(pairs, ":"),
	}
}

func Message(kind string, canonical []byte) ([]byte, error) {
	if !kinds[kind] {
		return nil, fmt.Errorf("%w: %q", ErrUnknownKind, kind)
	}
	return append([]byte("PaperHouse/v1/"+kind+"\n"), canonical...), nil
}

func (s *Signer) PublicKeys() []PublicKey {
	return []PublicKey{s.edPub, s.mlPub}
}

func (s *Signer) Sign(kind string, canonical []byte) (Signature, error) {
	msg, err := Message(kind, canonical)
	if err != nil {
		return Signature{}, err
	}
	mlSig, err := s.ml.Sign(nil, msg, mldsaSignOption)
	if err != nil {
		return Signature{}, fmt.Errorf("signer: ml-dsa sign: %w", err)
	}
	return Signature{
		KeyIDEd25519: s.edPub.KeyID,
		Ed25519:      ed25519.Sign(s.ed, msg),
		KeyIDMLDSA:   s.mlPub.KeyID,
		MLDSA:        mlSig,
	}, nil
}

func VerifyBoth(keys map[string]PublicKey, kind string, canonical []byte, sig Signature) error {
	msg, err := Message(kind, canonical)
	if err != nil {
		return err
	}
	edKey, ok := keys[sig.KeyIDEd25519]
	if !ok || edKey.Algorithm != AlgEd25519 || len(edKey.Bytes) != ed25519.PublicKeySize {
		return ErrUnknownKey
	}
	mlKey, ok := keys[sig.KeyIDMLDSA]
	if !ok || mlKey.Algorithm != AlgMLDSA65 {
		return ErrUnknownKey
	}
	mlPub, err := mldsa.NewPublicKey(mldsaParams, mlKey.Bytes)
	if err != nil {
		return ErrUnknownKey
	}
	edOK := ed25519.Verify(ed25519.PublicKey(edKey.Bytes), msg, sig.Ed25519)
	mlOK := mldsa.Verify(mlPub, msg, sig.MLDSA, mldsaSignOption) == nil
	if !edOK || !mlOK {
		return ErrInvalid
	}
	return nil
}

func KeyRing(keys ...PublicKey) map[string]PublicKey {
	ring := make(map[string]PublicKey, len(keys))
	for _, k := range keys {
		ring[k.KeyID] = k
	}
	return ring
}
