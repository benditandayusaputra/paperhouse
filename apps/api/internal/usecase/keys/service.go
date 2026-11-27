package keys

import (
	"context"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

type Repository interface {
	EnsureKeys(ctx context.Context, keys []domain.SigningKey) error
	ListKeys(ctx context.Context) ([]domain.SigningKey, error)
}

type Service struct {
	repo Repository
}

func NewService(repo Repository) *Service {
	return &Service{repo: repo}
}

func (s *Service) Bootstrap(ctx context.Context, keys []domain.SigningKey) error {
	return s.repo.EnsureKeys(ctx, keys)
}

func (s *Service) List(ctx context.Context) ([]domain.SigningKey, error) {
	return s.repo.ListKeys(ctx)
}
