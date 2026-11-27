package postgres

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

type Files struct {
	pool *pgxpool.Pool
}

func NewFiles(pool *pgxpool.Pool) *Files {
	return &Files{pool: pool}
}

func (r *Files) CreateFile(ctx context.Context, f domain.File) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
INSERT INTO files (id, owner_id, purpose, original_name, mime, size_bytes, sha256, storage_path)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`, f.ID, f.OwnerID, f.Purpose, f.Name, f.Mime, f.SizeBytes, f.SHA256, f.StoragePath)
	return err
}

func (r *Files) GetFile(ctx context.Context, id string) (domain.File, error) {
	var f domain.File
	err := Conn(ctx, r.pool).QueryRow(ctx, `
SELECT id, owner_id, purpose, original_name, mime, size_bytes, sha256, storage_path, created_at
FROM files WHERE id = $1 AND deleted_at IS NULL`, id).Scan(
		&f.ID, &f.OwnerID, &f.Purpose, &f.Name, &f.Mime, &f.SizeBytes, &f.SHA256, &f.StoragePath, &f.CreatedAt)
	return f, notFound(err)
}

func (r *Files) CanReadFile(ctx context.Context, fileID, userID string) (bool, error) {
	var ok bool
	err := Conn(ctx, r.pool).QueryRow(ctx, `
SELECT EXISTS (SELECT 1 FROM files f WHERE f.id = $1 AND f.deleted_at IS NULL AND f.owner_id = $2)
    OR EXISTS (SELECT 1 FROM users u WHERE u.avatar_file_id = $1 AND u.deleted_at IS NULL)
    OR EXISTS (SELECT 1 FROM projects p WHERE p.cover_file_id = $1 AND (p.status <> 'draft' OR p.owner_id = $2))
    OR EXISTS (SELECT 1 FROM applications a JOIN needs n ON n.id = a.need_id JOIN projects p ON p.id = n.project_id
               WHERE a.cv_file_id = $1 AND p.owner_id = $2)
    OR EXISTS (SELECT 1 FROM log_entry_versions v JOIN log_entries e ON e.id = v.entry_id JOIN agreements g ON g.id = e.agreement_id
               WHERE v.file_id = $1 AND (g.owner_id = $2 OR g.student_id = $2))`, fileID, userID).Scan(&ok)
	return ok, err
}
