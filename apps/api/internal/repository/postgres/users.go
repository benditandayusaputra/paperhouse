package postgres

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

type Users struct {
	pool *pgxpool.Pool
}

func NewUsers(pool *pgxpool.Pool) *Users {
	return &Users{pool: pool}
}

const selectUser = `
SELECT u.id, COALESCE(u.google_sub, ''), u.email, u.email_domain, u.name,
       u.is_student, u.is_owner, u.is_admin, u.last_view,
       COALESCE(u.title, ''), COALESCE(u.program, ''), COALESCE(u.semester, 0), COALESCE(u.faculty, ''),
       COALESCE(u.campus, ''), COALESCE(u.bio, ''),
       u.portfolio_mode, u.discoverable, u.email_notifications,
       u.signing_ack_at, u.onboarded_at, u.created_at,
       COALESCE(ARRAY(SELECT s.name::text FROM user_skills us JOIN skills s ON s.id = us.skill_id
                      WHERE us.user_id = u.id ORDER BY us.position), '{}'),
       (SELECT count(*) FROM notifications n WHERE n.user_id = u.id AND n.read_at IS NULL),
       COALESCE(u.avatar_file_id::text, '')
FROM users u
WHERE u.deleted_at IS NULL AND `

func (r *Users) one(ctx context.Context, where string, arg any) (domain.User, error) {
	var u domain.User
	err := Conn(ctx, r.pool).QueryRow(ctx, selectUser+where, arg).Scan(
		&u.ID, &u.GoogleSub, &u.Email, &u.EmailDomain, &u.Name,
		&u.Caps.Student, &u.Caps.Owner, &u.Caps.Admin, &u.LastView,
		&u.Title, &u.Program, &u.Semester, &u.Faculty, &u.Campus, &u.Bio,
		&u.Privacy.PortfolioMode, &u.Privacy.Discoverable, &u.Privacy.EmailNotifications,
		&u.SigningAckAt, &u.OnboardedAt, &u.CreatedAt, &u.Skills, &u.UnreadNotifications, &u.AvatarFileID,
	)
	return u, notFound(err)
}

func (r *Users) Get(ctx context.Context, id string) (domain.User, error) {
	return r.one(ctx, "u.id = $1", id)
}

func (r *Users) FindByGoogleSub(ctx context.Context, sub string) (domain.User, error) {
	return r.one(ctx, "u.google_sub = $1", sub)
}

func (r *Users) FindByEmail(ctx context.Context, email string) (domain.User, error) {
	return r.one(ctx, "u.email = $1", email)
}

const insertUser = `
INSERT INTO users (id, google_sub, email, email_domain, name, is_student, is_owner, is_admin, last_view,
                   title, program, semester, faculty, campus, bio, portfolio_mode, discoverable, email_notifications,
                   signing_ack_at, onboarded_at)
VALUES ($1, NULLIF($2, ''), $3, $4, $5, $6, $7, $8, $9,
        NULLIF($10, ''), NULLIF($11, ''), NULLIF($12, 0), NULLIF($13, ''), NULLIF($14, ''), NULLIF($15, ''), $16, $17, $18,
        $19, $20)`

func (r *Users) Create(ctx context.Context, u domain.User) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, insertUser,
		u.ID, u.GoogleSub, u.Email, u.EmailDomain, u.Name, u.Caps.Student, u.Caps.Owner, u.Caps.Admin, u.LastView,
		u.Title, u.Program, u.Semester, u.Faculty, u.Campus, u.Bio,
		u.Privacy.PortfolioMode, u.Privacy.Discoverable, u.Privacy.EmailNotifications,
		u.SigningAckAt, u.OnboardedAt)
	return err
}

func (r *Users) LinkGoogle(ctx context.Context, userID, sub string) error {
	_, err := Conn(ctx, r.pool).Exec(ctx,
		`UPDATE users SET google_sub = $2, updated_at = now() WHERE id = $1 AND google_sub IS NULL`, userID, sub)
	return err
}

const onboardUser = `
UPDATE users SET is_student = $2, is_owner = $3, is_admin = $4, last_view = $5,
       name = $6, title = NULLIF($7, ''), program = NULLIF($8, ''), semester = NULLIF($9, 0),
       faculty = NULLIF($10, ''), bio = NULLIF($11, ''),
       portfolio_mode = $12, discoverable = $13, email_notifications = $14,
       signing_ack_at = $15, onboarded_at = $15, updated_at = now()
WHERE id = $1 AND onboarded_at IS NULL`

func (r *Users) Onboard(ctx context.Context, id string, caps domain.Capabilities, lastView string, p domain.Profile, privacy domain.Privacy, at time.Time) error {
	tag, err := Conn(ctx, r.pool).Exec(ctx, onboardUser, id, caps.Student, caps.Owner, caps.Admin, lastView,
		p.Name, p.Title, p.Program, p.Semester, p.Faculty, p.Bio,
		privacy.PortfolioMode, privacy.Discoverable, privacy.EmailNotifications, at)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrInvalidTransition
	}
	return nil
}

func (r *Users) ReplaceSkills(ctx context.Context, userID string, skills []string) error {
	q := Conn(ctx, r.pool)
	if _, err := q.Exec(ctx, `DELETE FROM user_skills WHERE user_id = $1`, userID); err != nil {
		return err
	}
	for i, name := range skills {
		id, err := skillID(ctx, q, name)
		if err != nil {
			return err
		}
		if _, err := q.Exec(ctx, `INSERT INTO user_skills (user_id, skill_id, position) VALUES ($1, $2, $3)`, userID, id, i); err != nil {
			return err
		}
	}
	return nil
}

func (r *Users) SetLastView(ctx context.Context, id, view string) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `UPDATE users SET last_view = $2, updated_at = now() WHERE id = $1`, id, view)
	return err
}

func (r *Users) UpdateProfile(ctx context.Context, id string, p domain.Profile) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
UPDATE users SET name = $2, title = NULLIF($3, ''), program = NULLIF($4, ''), semester = NULLIF($5, 0),
       faculty = NULLIF($6, ''), bio = NULLIF($7, ''), updated_at = now()
WHERE id = $1`, id, p.Name, p.Title, p.Program, p.Semester, p.Faculty, p.Bio)
	return err
}

func (r *Users) UpdatePrivacy(ctx context.Context, id string, privacy domain.Privacy) error {
	_, err := Conn(ctx, r.pool).Exec(ctx, `
UPDATE users SET portfolio_mode = $2, discoverable = $3, email_notifications = $4, updated_at = now() WHERE id = $1`,
		id, privacy.PortfolioMode, privacy.Discoverable, privacy.EmailNotifications)
	return err
}

func (r *Users) RequestDeletion(ctx context.Context, requestID, userID string, at time.Time) (bool, error) {
	tag, err := Conn(ctx, r.pool).Exec(ctx, `
INSERT INTO deletion_requests (id, user_id, created_at)
SELECT $1, $2, $3
WHERE NOT EXISTS (SELECT 1 FROM deletion_requests WHERE user_id = $2 AND status = 'requested')`, requestID, userID, at)
	return tag.RowsAffected() == 1, err
}

func (r *Users) SetAvatar(ctx context.Context, userID, fileID string) (bool, error) {
	tag, err := Conn(ctx, r.pool).Exec(ctx, `
UPDATE users SET avatar_file_id = NULLIF($2, '')::uuid, updated_at = now()
WHERE id = $1 AND ($2 = '' OR EXISTS (
    SELECT 1 FROM files f WHERE f.id = NULLIF($2, '')::uuid AND f.owner_id = $1 AND f.purpose = 'avatar' AND f.deleted_at IS NULL))`,
		userID, fileID)
	return tag.RowsAffected() == 1, err
}
