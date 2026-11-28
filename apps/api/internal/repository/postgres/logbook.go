package postgres

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

type Logbook struct {
	pool *pgxpool.Pool
}

func NewLogbook(pool *pgxpool.Pool) *Logbook {
	return &Logbook{pool: pool}
}

const selectEntry = `
SELECT e.id, e.code, e.agreement_id, e.student_id, e.week_no, e.status, e.submitted_at,
       EXISTS (SELECT 1 FROM portfolio_public_entries pe WHERE pe.entry_id = e.id)
FROM log_entries e WHERE `

func (r *Logbook) entries(ctx context.Context, where string, args ...any) ([]domain.Entry, error) {
	rows, err := Conn(ctx, r.pool).Query(ctx, selectEntry+where, args...)
	if err != nil {
		return nil, err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.Entry, error) {
		var e domain.Entry
		err := row.Scan(&e.ID, &e.Code, &e.AgreementID, &e.StudentID, &e.WeekNo, &e.Status, &e.SubmittedAt, &e.IsPublic)
		return e, err
	})
	if err != nil || len(list) == 0 {
		return list, err
	}
	ids := make([]string, len(list))
	for i, e := range list {
		ids[i] = e.ID
	}
	versions, err := r.versions(ctx, ids)
	if err != nil {
		return nil, err
	}
	for i := range list {
		list[i].Versions = versions[list[i].ID]
	}
	return list, nil
}

func (r *Logbook) versions(ctx context.Context, entryIDs []string) (map[string][]domain.EntryVersion, error) {
	rows, err := Conn(ctx, r.pool).Query(ctx, `
SELECT v.id, v.entry_id, v.version_no, v.status, v.work_date, v.minutes, v.credit_role, v.description,
       COALESCE(v.evidence_url, ''), COALESCE(v.file_id::text, ''), v.submitted_at,
       COALESCE(v.verified_by::text, ''), COALESCE(u.name, ''), v.verified_at,
       COALESCE(v.returned_by::text, ''), v.returned_at, COALESCE(v.return_note, ''),
       COALESCE(v.canonical, ''), COALESCE(v.content_hash, ''), v.sig_ed25519, v.sig_mldsa,
       COALESCE(v.key_id_ed25519, ''), COALESCE(v.key_id_mldsa, ''), v.signed_at, v.created_at,
       f.id, f.original_name, f.mime, f.size_bytes, f.sha256
FROM log_entry_versions v
LEFT JOIN users u ON u.id = v.verified_by
LEFT JOIN files f ON f.id = v.file_id
WHERE v.entry_id = ANY($1)
ORDER BY v.entry_id, v.version_no DESC`, entryIDs)
	if err != nil {
		return nil, err
	}
	out := map[string][]domain.EntryVersion{}
	_, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (struct{}, error) {
		var v domain.EntryVersion
		var fileID, fileName, fileMime, fileSHA *string
		var fileSize *int64
		err := row.Scan(&v.ID, &v.EntryID, &v.No, &v.Status, &v.WorkDate, &v.Minutes, &v.Role, &v.Description,
			&v.EvidenceURL, &v.FileID, &v.SubmittedAt, &v.VerifiedBy, &v.VerifierName, &v.VerifiedAt,
			&v.ReturnedBy, &v.ReturnedAt, &v.ReturnNote, &v.Canonical, &v.ContentHash, &v.SigEd25519, &v.SigMLDSA,
			&v.KeyIDEd25519, &v.KeyIDMLDSA, &v.SignedAt, &v.CreatedAt,
			&fileID, &fileName, &fileMime, &fileSize, &fileSHA)
		if fileID != nil {
			v.File = &domain.File{ID: *fileID, Name: *fileName, Mime: *fileMime, SizeBytes: *fileSize, SHA256: *fileSHA}
		}
		out[v.EntryID] = append(out[v.EntryID], v)
		return struct{}{}, err
	})
	return out, err
}

func (r *Logbook) GetEntry(ctx context.Context, id string) (domain.Entry, error) {
	list, err := r.entries(ctx, "e.id = $1", id)
	if err != nil {
		return domain.Entry{}, err
	}
	if len(list) == 0 {
		return domain.Entry{}, domain.ErrNotFound
	}
	return list[0], nil
}

func (r *Logbook) LockEntry(ctx context.Context, id string) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `SELECT 1 FROM log_entries WHERE id = $1 FOR UPDATE`, id)
	return err
}

func (r *Logbook) ListEntries(ctx context.Context, agreementID string) ([]domain.Entry, error) {
	return r.entries(ctx, "e.agreement_id = $1 ORDER BY e.week_no DESC", agreementID)
}

func (r *Logbook) EntryForWeek(ctx context.Context, agreementID string, week int) (string, error) {
	var id string
	err := Conn(ctx, r.pool).QueryRow(ctx, `SELECT id FROM log_entries WHERE agreement_id = $1 AND week_no = $2`, agreementID, week).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", nil
	}
	return id, err
}

func (r *Logbook) CreateEntry(ctx context.Context, e domain.Entry, v domain.EntryVersion) (domain.Entry, error) {
	q := Conn(ctx, r.pool)
	err := q.QueryRow(ctx, `
INSERT INTO log_entries (id, code, agreement_id, student_id, week_no, current_version_no, status, submitted_at, created_at, updated_at)
VALUES ($1, 'PH-REC-' || lpad(nextval('record_code_seq')::text, 4, '0'), $2, $3, $4, 1, $5, $6, $7, $7)
RETURNING code`, e.ID, e.AgreementID, e.StudentID, e.WeekNo, e.Status, e.SubmittedAt, v.CreatedAt).Scan(&e.Code)
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" {
		return domain.Entry{}, &domain.Error{Code: "entry_exists_for_week", Message: "You already have an entry for this week."}
	}
	if err != nil {
		return domain.Entry{}, err
	}
	return e, r.InsertVersion(ctx, v)
}

func (r *Logbook) InsertVersion(ctx context.Context, v domain.EntryVersion) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
INSERT INTO log_entry_versions (id, entry_id, version_no, status, work_date, minutes, credit_role, description,
                                evidence_url, file_id, submitted_at, created_at, updated_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NULLIF($9, ''), NULLIF($10, '')::uuid, $11, $12, $12)`,
		v.ID, v.EntryID, v.No, v.Status, v.WorkDate, v.Minutes, v.Role, v.Description, v.EvidenceURL, v.FileID, v.SubmittedAt, v.CreatedAt)
	return err
}

func (r *Logbook) UpdateVersion(ctx context.Context, v domain.EntryVersion) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
UPDATE log_entry_versions SET status = $2, work_date = $3, minutes = $4, credit_role = $5, description = $6,
       evidence_url = NULLIF($7, ''), file_id = NULLIF($8, '')::uuid, submitted_at = $9,
       returned_by = NULL, returned_at = NULL, return_note = NULL, updated_at = now()
WHERE id = $1 AND status IN ('draft', 'returned')`,
		v.ID, v.Status, v.WorkDate, v.Minutes, v.Role, v.Description, v.EvidenceURL, v.FileID, v.SubmittedAt)
	return err
}

func (r *Logbook) SetEntryState(ctx context.Context, id, status string, currentVersion int, submittedAt *time.Time) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
UPDATE log_entries SET status = $2, current_version_no = $3, submitted_at = COALESCE($4, submitted_at), updated_at = now()
WHERE id = $1`, id, status, currentVersion, submittedAt)
	return err
}

func (r *Logbook) MarkVerified(ctx context.Context, v domain.EntryVersion) (bool, error) {
	tag, err := Conn(ctx, r.pool).Exec(ctx, `
UPDATE log_entry_versions SET status = 'verified', verified_by = $2, verified_at = $3, canonical = $4, content_hash = $5,
       sig_ed25519 = $6, sig_mldsa = $7, key_id_ed25519 = $8, key_id_mldsa = $9, signed_at = $3, updated_at = $3
WHERE id = $1 AND status = 'pending'`,
		v.ID, v.VerifiedBy, v.VerifiedAt, v.Canonical, v.ContentHash, v.SigEd25519, v.SigMLDSA, v.KeyIDEd25519, v.KeyIDMLDSA)
	return tag.RowsAffected() == 1, err
}

func (r *Logbook) MarkReturned(ctx context.Context, versionID, ownerID, note string, at time.Time) (bool, error) {
	tag, err := Conn(ctx, r.pool).Exec(ctx, `
UPDATE log_entry_versions SET status = 'returned', returned_by = $2, returned_at = $3, return_note = $4, updated_at = $3
WHERE id = $1 AND status = 'pending'`, versionID, ownerID, at, note)
	return tag.RowsAffected() == 1, err
}

func (r *Logbook) DeleteEntry(ctx context.Context, id string) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `DELETE FROM log_entries WHERE id = $1 AND status = 'draft' AND current_version_no = 1`, id)
	return err
}

var queueOrder = map[string]string{
	domain.EntryPending:  "e.submitted_at, e.id",
	domain.EntryVerified: "e.updated_at DESC, e.id",
	domain.EntryReturned: "e.updated_at DESC, e.id",
}

func (r *Logbook) QueueEntryIDs(ctx context.Context, ownerID, projectID, status string) ([]string, error) {
	order, ok := queueOrder[status]
	if !ok {
		return nil, fmt.Errorf("unknown queue status %q", status)
	}
	rows, err := Conn(ctx, r.pool).Query(ctx, `
SELECT e.id FROM log_entries e JOIN agreements g ON g.id = e.agreement_id
WHERE g.owner_id = $1 AND e.status = $3 AND ($2 = '' OR g.project_id::text = $2)
ORDER BY `+order, ownerID, projectID, status)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

func (r *Logbook) EntriesByID(ctx context.Context, ids []string) ([]domain.Entry, error) {
	list, err := r.entries(ctx, "e.id = ANY($1)", ids)
	if err != nil {
		return nil, err
	}
	byID := map[string]domain.Entry{}
	for _, e := range list {
		byID[e.ID] = e
	}
	ordered := make([]domain.Entry, 0, len(ids))
	for _, id := range ids {
		if e, ok := byID[id]; ok {
			ordered = append(ordered, e)
		}
	}
	return ordered, nil
}

func (r *Logbook) OwnerEntryCounts(ctx context.Context, ownerID, projectID string) (map[string]int, error) {
	rows, err := Conn(ctx, r.pool).Query(ctx, `
SELECT e.status, count(*) FROM log_entries e JOIN agreements g ON g.id = e.agreement_id
WHERE g.owner_id = $1 AND ($2 = '' OR g.project_id::text = $2) GROUP BY e.status`, ownerID, projectID)
	if err != nil {
		return nil, err
	}
	out := map[string]int{}
	_, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (struct{}, error) {
		var status string
		var n int
		err := row.Scan(&status, &n)
		out[status] = n
		return struct{}{}, err
	})
	return out, err
}

func (r *Logbook) ListStudentEntries(ctx context.Context, studentID string) ([]domain.Entry, error) {
	return r.entries(ctx, "e.student_id = $1 ORDER BY e.agreement_id, e.week_no", studentID)
}
