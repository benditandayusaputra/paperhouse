package storage

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"time"
)

type Disk struct {
	Dir string
}

func (d Disk) Save(id string, at time.Time, data []byte) (path, sum string, err error) {
	rel := filepath.Join(at.Format("2006"), at.Format("01"), id)
	full := filepath.Join(d.Dir, rel)
	if err := os.MkdirAll(filepath.Dir(full), 0o700); err != nil {
		return "", "", err
	}
	if err := os.WriteFile(full, data, 0o600); err != nil {
		return "", "", fmt.Errorf("storage: write: %w", err)
	}
	h := sha256.Sum256(data)
	return rel, hex.EncodeToString(h[:]), nil
}

func (d Disk) Open(rel string) (io.ReadCloser, error) {
	root, err := os.OpenRoot(d.Dir)
	if err != nil {
		return nil, err
	}
	defer root.Close()
	return root.Open(rel)
}
