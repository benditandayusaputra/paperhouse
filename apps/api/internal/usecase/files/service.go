package files

import (
	"bytes"
	"context"
	"io"
	"net/http"
	"path/filepath"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase"
)

type Repository interface {
	CreateFile(ctx context.Context, f domain.File) error
	GetFile(ctx context.Context, id string) (domain.File, error)
	CanReadFile(ctx context.Context, fileID, userID string) (bool, error)
}

type Storage interface {
	Save(id string, at time.Time, data []byte) (path, sum string, err error)
	Open(path string) (io.ReadCloser, error)
}

var (
	ErrTooLarge    = &domain.Error{Code: "file_too_large", Message: "This file is too large."}
	ErrUnsupported = &domain.Error{Code: "unsupported_file_type", Message: "This file type is not supported."}
)

var allowed = map[string]map[string]string{
	"cv":       {".pdf": "application/pdf"},
	"avatar":   {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp"},
	"cover":    {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp"},
	"evidence": {".pdf": "application/pdf", ".csv": "text/csv", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".md": "text/markdown", ".txt": "text/plain"},
}

type Service struct {
	Repo        Repository
	Storage     Storage
	Clock       clock.Clock
	MaxUploadMB int
}

func (s *Service) limit(purpose string) int64 {
	switch purpose {
	case "cv":
		return 5 << 20
	case "avatar", "cover":
		return 2 << 20
	}
	return int64(s.MaxUploadMB) << 20
}

func contentMatches(ext string, data []byte) bool {
	sniffed := http.DetectContentType(data[:min(len(data), 512)])
	switch ext {
	case ".pdf":
		return sniffed == "application/pdf"
	case ".png":
		return sniffed == "image/png"
	case ".jpg", ".jpeg":
		return sniffed == "image/jpeg"
	case ".webp":
		return sniffed == "image/webp"
	case ".csv", ".md", ".txt":
		return strings.HasPrefix(sniffed, "text/plain") && utf8.Valid(data)
	}
	return false
}

func (s *Service) Upload(ctx context.Context, actor domain.Actor, purpose, name string, data []byte) (domain.File, error) {
	types, ok := allowed[purpose]
	if !ok {
		return domain.File{}, domain.Validation(map[string]string{"purpose": "Choose cv, evidence, avatar or cover."})
	}
	if len(data) == 0 {
		return domain.File{}, domain.Validation(map[string]string{"file": "Choose a file."})
	}
	if int64(len(data)) > s.limit(purpose) {
		return domain.File{}, ErrTooLarge
	}
	name = filepath.Base(strings.TrimSpace(name))
	ext := strings.ToLower(filepath.Ext(name))
	mime, ok := types[ext]
	if !ok {
		return domain.File{}, ErrUnsupported
	}
	if !contentMatches(ext, data) {
		return domain.File{}, ErrUnsupported
	}
	if utf8.RuneCountInString(name) > 200 {
		name = string([]rune(name)[:190]) + ext
	}
	now := s.Clock.Now()
	f := domain.File{ID: usecase.NewID(), OwnerID: actor.UserID, Purpose: purpose, Name: name, Mime: mime, SizeBytes: int64(len(data))}
	path, sum, err := s.Storage.Save(f.ID, now, data)
	if err != nil {
		return domain.File{}, err
	}
	f.StoragePath, f.SHA256 = path, sum
	if err := s.Repo.CreateFile(ctx, f); err != nil {
		return domain.File{}, err
	}
	return f, nil
}

func (s *Service) Open(ctx context.Context, actor domain.Actor, id string) (domain.File, io.ReadCloser, error) {
	ok, err := s.Repo.CanReadFile(ctx, id, actor.UserID)
	if err != nil {
		return domain.File{}, nil, err
	}
	if !ok {
		return domain.File{}, nil, domain.ErrNotFound
	}
	f, err := s.Repo.GetFile(ctx, id)
	if err != nil {
		return domain.File{}, nil, err
	}
	r, err := s.Storage.Open(f.StoragePath)
	return f, r, err
}

func ReadLimited(r io.Reader, limit int64) ([]byte, error) {
	var buf bytes.Buffer
	n, err := io.Copy(&buf, io.LimitReader(r, limit+1))
	if err != nil {
		return nil, err
	}
	if n > limit {
		return nil, ErrTooLarge
	}
	return buf.Bytes(), nil
}

func (s *Service) OpenPublic(ctx context.Context, id, purpose string) (domain.File, io.ReadCloser, error) {
	f, err := s.Repo.GetFile(ctx, id)
	if err != nil {
		return domain.File{}, nil, err
	}
	if f.Purpose != purpose {
		return domain.File{}, nil, domain.ErrNotFound
	}
	r, err := s.Storage.Open(f.StoragePath)
	return f, r, err
}
