-- PaperHouse reference schema (PostgreSQL 17)
-- Source of truth for the data model. Migrations in apps/api/migrations are created from this file.
-- Part 1 (core, F1 to F6, F10 to F12) becomes 000001_init.up.sql in Phase 0.
-- Part 2 (FINAL DAY, F7 to F9) becomes three migrations on 16 Dec 2026 only:
-- 000002_paste_drafts (F7), 000003_informant_consent (F8), 000004_funding (F9).
-- Conventions: uuid v7 primary keys generated in Go, timestamptz in UTC, money as bigint rupiah,
-- work durations as integer minutes, enums as text with CHECK constraints (easy to migrate).

CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =====================================================================
-- PART 1: CORE
-- =====================================================================

CREATE TABLE users (
    id                  uuid PRIMARY KEY,
    google_sub          text UNIQUE,
    email               citext NOT NULL UNIQUE,
    email_domain        citext NOT NULL,
    name                text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
    is_student          boolean NOT NULL DEFAULT false,
    is_owner            boolean NOT NULL DEFAULT false,
    is_admin            boolean NOT NULL DEFAULT false,
    last_view           text NOT NULL DEFAULT 'student' CHECK (last_view IN ('student', 'owner')),
    title               text CHECK (char_length(title) <= 80),
    program             text CHECK (char_length(program) <= 80),
    semester            smallint CHECK (semester BETWEEN 1 AND 14),
    faculty             text CHECK (char_length(faculty) <= 80),
    campus              text CHECK (char_length(campus) <= 120),
    bio                 text CHECK (char_length(bio) <= 280),
    portfolio_mode      text NOT NULL DEFAULT 'share' CHECK (portfolio_mode IN ('share', 'never')),
    discoverable        boolean NOT NULL DEFAULT false,
    email_notifications boolean NOT NULL DEFAULT true,
    signing_ack_at      timestamptz,
    onboarded_at        timestamptz,
    deleted_at          timestamptz,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX users_email_domain_idx ON users (email_domain);

CREATE TABLE skills (
    id         bigserial PRIMARY KEY,
    name       citext NOT NULL UNIQUE CHECK (char_length(name) BETWEEN 2 AND 40),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE user_skills (
    user_id  uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    skill_id bigint NOT NULL REFERENCES skills (id),
    position smallint NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, skill_id)
);

CREATE TABLE campus_domains (
    domain     citext PRIMARY KEY CHECK (domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
    audience   text NOT NULL CHECK (audience IN ('students', 'staff')),
    added_by   uuid REFERENCES users (id),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE blocked_signins (
    domain citext NOT NULL,
    day    date NOT NULL,
    count  integer NOT NULL DEFAULT 0,
    PRIMARY KEY (domain, day)
);

CREATE TABLE sessions (
    id           uuid PRIMARY KEY,
    user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    family_id    uuid NOT NULL,
    refresh_hash bytea NOT NULL UNIQUE,
    method       text NOT NULL DEFAULT 'google' CHECK (method IN ('google', 'demo')),
    user_agent   text,
    ip_hash      text,
    created_at   timestamptz NOT NULL DEFAULT now(),
    expires_at   timestamptz NOT NULL,
    rotated_at   timestamptz,
    replaced_by  uuid REFERENCES sessions (id),
    revoked_at   timestamptz
);
CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_family_idx ON sessions (family_id);

CREATE TABLE files (
    id            uuid PRIMARY KEY,
    owner_id      uuid NOT NULL REFERENCES users (id),
    purpose       text NOT NULL CHECK (purpose IN ('cv', 'evidence')),
    original_name text NOT NULL CHECK (char_length(original_name) <= 200),
    mime          text NOT NULL,
    size_bytes    bigint NOT NULL CHECK (size_bytes > 0),
    sha256        text NOT NULL,
    storage_path  text NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now(),
    deleted_at    timestamptz
);

CREATE TABLE projects (
    id           uuid PRIMARY KEY,
    slug         text NOT NULL UNIQUE,
    owner_id     uuid NOT NULL REFERENCES users (id),
    title        text NOT NULL CHECK (char_length(title) BETWEEN 5 AND 140),
    abstract     text NOT NULL DEFAULT '' CHECK (char_length(abstract) <= 1500),
    faculty      text NOT NULL DEFAULT '',
    program      text NOT NULL DEFAULT '',
    start_date   date,
    end_date     date,
    status       text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'ongoing', 'closed')),
    published_at timestamptz,
    closed_at    timestamptz,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    CHECK (start_date IS NULL OR end_date IS NULL OR start_date <= end_date)
);
CREATE INDEX projects_owner_idx ON projects (owner_id, status);

CREATE TABLE needs (
    id                    uuid PRIMARY KEY,
    project_id            uuid NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    type                  text NOT NULL CHECK (type IN ('assistant', 'informant', 'funds', 'resources')),
    status                text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'filled', 'closed')),
    source                text NOT NULL DEFAULT 'form' CHECK (source IN ('form', 'paste')),
    title                 text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 100),
    description           text NOT NULL DEFAULT '' CHECK (char_length(description) <= 1000),
    -- assistant
    hours_per_week        smallint CHECK (hours_per_week BETWEEN 1 AND 40),
    duration_weeks        smallint CHECK (duration_weeks BETWEEN 1 AND 52),
    slots                 smallint CHECK (slots BETWEEN 1 AND 20),
    work_mode             text CHECK (work_mode IN ('onsite', 'remote', 'both')),
    apply_by              date,
    recognition_ack       boolean NOT NULL DEFAULT false,
    recognition_coauthor  text CHECK (char_length(recognition_coauthor) <= 200),
    recognition_cert      boolean NOT NULL DEFAULT false,
    -- informant
    informant_target      smallint CHECK (informant_target BETWEEN 1 AND 500),
    session_minutes       smallint CHECK (session_minutes BETWEEN 5 AND 240),
    informant_mode        text CHECK (informant_mode IN ('online', 'onsite', 'both')),
    -- funds (target only; goals and pledges are Final Day)
    funds_target          bigint CHECK (funds_target BETWEEN 10000 AND 1000000000),
    -- resources
    resource_item         text CHECK (char_length(resource_item) <= 100),
    resource_qty_needed   smallint CHECK (resource_qty_needed BETWEEN 1 AND 999),
    resource_qty_offered  smallint NOT NULL DEFAULT 0 CHECK (resource_qty_offered >= 0),
    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now(),
    CHECK (type <> 'assistant' OR (hours_per_week IS NOT NULL AND duration_weeks IS NOT NULL AND slots IS NOT NULL AND work_mode IS NOT NULL AND apply_by IS NOT NULL)),
    CHECK (type <> 'informant' OR (informant_target IS NOT NULL AND session_minutes IS NOT NULL AND informant_mode IS NOT NULL)),
    CHECK (type <> 'funds' OR funds_target IS NOT NULL),
    CHECK (type <> 'resources' OR (resource_item IS NOT NULL AND resource_qty_needed IS NOT NULL))
);
CREATE INDEX needs_project_idx ON needs (project_id);
CREATE INDEX needs_open_idx ON needs (type, status, apply_by);

CREATE TABLE need_skills (
    need_id  uuid NOT NULL REFERENCES needs (id) ON DELETE CASCADE,
    skill_id bigint NOT NULL REFERENCES skills (id),
    position smallint NOT NULL DEFAULT 0,
    PRIMARY KEY (need_id, skill_id)
);

CREATE TABLE need_credit_roles (
    need_id     uuid NOT NULL REFERENCES needs (id) ON DELETE CASCADE,
    credit_role text NOT NULL CHECK (credit_role IN (
        'conceptualization', 'data_curation', 'formal_analysis', 'funding_acquisition', 'investigation',
        'methodology', 'project_administration', 'resources', 'software', 'supervision', 'validation',
        'visualization', 'writing_original_draft', 'writing_review_editing')),
    PRIMARY KEY (need_id, credit_role)
);

CREATE TABLE applications (
    id              uuid PRIMARY KEY,
    need_id         uuid NOT NULL REFERENCES needs (id),
    student_id      uuid NOT NULL REFERENCES users (id),
    status          text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'shortlisted', 'accepted', 'declined', 'withdrawn')),
    motivation      text NOT NULL CHECK (char_length(motivation) BETWEEN 30 AND 500),
    hours_per_week  smallint NOT NULL CHECK (hours_per_week BETWEEN 1 AND 40),
    available_from  date NOT NULL,
    preferred_days  text[] NOT NULL DEFAULT '{}',
    cv_file_id      uuid REFERENCES files (id),
    share_profile   boolean NOT NULL CHECK (share_profile = true),
    match_percent   smallint NOT NULL CHECK (match_percent BETWEEN 0 AND 100),
    submitted_at    timestamptz NOT NULL DEFAULT now(),
    shortlisted_at  timestamptz,
    decided_at      timestamptz,
    withdrawn_at    timestamptz,
    decline_reason  text CHECK (decline_reason IS NULL OR char_length(decline_reason) BETWEEN 5 AND 500),
    updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX applications_active_unique ON applications (need_id, student_id)
    WHERE status IN ('submitted', 'shortlisted', 'accepted');
CREATE INDEX applications_student_idx ON applications (student_id, status);
CREATE INDEX applications_need_idx ON applications (need_id, status, match_percent DESC);

CREATE SEQUENCE agreement_code_seq START 1;

CREATE TABLE agreements (
    id                  uuid PRIMARY KEY,
    code                text NOT NULL UNIQUE,                   -- PH-AGR-0012
    application_id      uuid NOT NULL UNIQUE REFERENCES applications (id),
    project_id          uuid NOT NULL REFERENCES projects (id),
    owner_id            uuid NOT NULL REFERENCES users (id),
    student_id          uuid NOT NULL REFERENCES users (id),
    status              text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'awaiting_student', 'change_requested', 'active', 'ended')),
    active_version_no   integer,
    pending_version_no  integer,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    CHECK (owner_id <> student_id)
);
CREATE INDEX agreements_owner_idx ON agreements (owner_id, status);
CREATE INDEX agreements_student_idx ON agreements (student_id, status);

CREATE TABLE agreement_versions (
    id                   uuid PRIMARY KEY,
    agreement_id         uuid NOT NULL REFERENCES agreements (id) ON DELETE CASCADE,
    version_no           integer NOT NULL CHECK (version_no >= 1),
    status               text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'approved', 'change_requested', 'superseded')),
    hours_per_week       smallint NOT NULL CHECK (hours_per_week BETWEEN 1 AND 40),
    start_date           date NOT NULL,
    end_date             date NOT NULL,
    recognition_ack      boolean NOT NULL DEFAULT false,
    recognition_coauthor text CHECK (char_length(recognition_coauthor) <= 200),
    recognition_cert     boolean NOT NULL DEFAULT false,
    created_by           uuid NOT NULL REFERENCES users (id),
    created_at           timestamptz NOT NULL DEFAULT now(),
    sent_at              timestamptz,
    owner_approved_at    timestamptz,
    student_approved_at  timestamptz,
    change_note          text CHECK (char_length(change_note) BETWEEN 10 AND 500),
    change_requested_at  timestamptz,
    canonical            text,
    content_hash         text,
    sig_ed25519          bytea,
    sig_mldsa            bytea,
    key_id_ed25519       text,
    key_id_mldsa         text,
    signed_at            timestamptz,
    UNIQUE (agreement_id, version_no),
    CHECK (start_date <= end_date AND end_date <= start_date + 364)
);

CREATE TABLE agreement_version_roles (
    version_id  uuid NOT NULL REFERENCES agreement_versions (id) ON DELETE CASCADE,
    credit_role text NOT NULL,
    degree      text NOT NULL CHECK (degree IN ('lead', 'equal', 'supporting')),
    PRIMARY KEY (version_id, credit_role)
);

CREATE SEQUENCE record_code_seq START 1;

CREATE TABLE log_entries (
    id                 uuid PRIMARY KEY,
    code               text NOT NULL UNIQUE,                    -- PH-REC-0007
    agreement_id       uuid NOT NULL REFERENCES agreements (id),
    student_id         uuid NOT NULL REFERENCES users (id),
    week_no            integer NOT NULL CHECK (week_no >= 1),
    current_version_no integer NOT NULL DEFAULT 1,
    status             text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending', 'verified', 'returned')),
    submitted_at       timestamptz,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    UNIQUE (agreement_id, week_no)
);
CREATE INDEX log_entries_queue_idx ON log_entries (status, submitted_at) WHERE status = 'pending';

CREATE TABLE log_entry_versions (
    id             uuid PRIMARY KEY,
    entry_id       uuid NOT NULL REFERENCES log_entries (id) ON DELETE CASCADE,
    version_no     integer NOT NULL CHECK (version_no >= 1),
    status         text NOT NULL CHECK (status IN ('draft', 'pending', 'verified', 'returned')),
    work_date      date NOT NULL,
    minutes        integer NOT NULL CHECK (minutes BETWEEN 30 AND 2400 AND minutes % 30 = 0),
    credit_role    text NOT NULL,
    description    text NOT NULL CHECK (char_length(description) BETWEEN 10 AND 600),
    evidence_url   text CHECK (evidence_url ~ '^https://' AND char_length(evidence_url) <= 500),
    file_id        uuid REFERENCES files (id),
    submitted_at   timestamptz,
    verified_by    uuid REFERENCES users (id),
    verified_at    timestamptz,
    returned_by    uuid REFERENCES users (id),
    returned_at    timestamptz,
    return_note    text CHECK (char_length(return_note) BETWEEN 3 AND 500),
    canonical      text,
    content_hash   text,
    sig_ed25519    bytea,
    sig_mldsa      bytea,
    key_id_ed25519 text,
    key_id_mldsa   text,
    signed_at      timestamptz,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    UNIQUE (entry_id, version_no)
);

-- A verified version is immutable.
CREATE FUNCTION forbid_verified_version_update() RETURNS trigger AS $$
BEGIN
    IF OLD.status = 'verified' THEN
        RAISE EXCEPTION 'verified log entry versions are immutable';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER log_entry_versions_immutable
    BEFORE UPDATE ON log_entry_versions
    FOR EACH ROW EXECUTE FUNCTION forbid_verified_version_update();

CREATE TABLE signing_keys (
    key_id      text PRIMARY KEY,
    algorithm   text NOT NULL CHECK (algorithm IN ('ed25519', 'ml-dsa-65')),
    public_key  bytea NOT NULL,
    fingerprint text NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    retired_at  timestamptz
);

CREATE TABLE portfolios (
    id         uuid PRIMARY KEY,
    student_id uuid NOT NULL UNIQUE REFERENCES users (id),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE portfolio_public_entries (
    portfolio_id uuid NOT NULL REFERENCES portfolios (id) ON DELETE CASCADE,
    entry_id     uuid NOT NULL REFERENCES log_entries (id),
    PRIMARY KEY (portfolio_id, entry_id)
);

CREATE TABLE portfolio_links (
    id           uuid PRIMARY KEY,
    portfolio_id uuid NOT NULL REFERENCES portfolios (id),
    slug         text NOT NULL UNIQUE,
    status       text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
    created_at   timestamptz NOT NULL DEFAULT now(),
    revoked_at   timestamptz
);
CREATE UNIQUE INDEX portfolio_links_one_active ON portfolio_links (portfolio_id) WHERE status = 'active';

CREATE TABLE portfolio_snapshots (
    id             uuid PRIMARY KEY,
    link_id        uuid NOT NULL REFERENCES portfolio_links (id),
    canonical      text NOT NULL,
    content_hash   text NOT NULL,
    sig_ed25519    bytea NOT NULL,
    sig_mldsa      bytea NOT NULL,
    key_id_ed25519 text NOT NULL REFERENCES signing_keys (key_id),
    key_id_mldsa   text NOT NULL REFERENCES signing_keys (key_id),
    entry_count    integer NOT NULL,
    total_minutes  integer NOT NULL,
    signed_at      timestamptz NOT NULL,
    superseded_at  timestamptz
);
CREATE INDEX portfolio_snapshots_link_idx ON portfolio_snapshots (link_id, signed_at DESC);

CREATE TABLE notifications (
    id         uuid PRIMARY KEY,
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    kind       text NOT NULL,
    tone       text NOT NULL CHECK (tone IN ('info', 'ok', 'warn', 'bad')),
    title      text NOT NULL,
    body       text NOT NULL DEFAULT '',
    link       text NOT NULL,
    read_at    timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);

CREATE TABLE audit_events (
    id            bigserial PRIMARY KEY,
    at            timestamptz NOT NULL DEFAULT now(),
    actor_id      uuid REFERENCES users (id),
    actor_label   text NOT NULL,
    action        text NOT NULL CHECK (action IN (
        'sign_in', 'sign_in_blocked', 'verified', 'returned', 'signed', 'revoked', 'edited', 'approved',
        'change_requested', 'domain_added', 'domain_removed', 'account_deletion_requested',
        'consent_given', 'consent_withdrawn', 'pledge_simulated')),
    subject_type  text NOT NULL,
    subject_id    text NOT NULL,
    subject_label text NOT NULL,
    hash          text,
    meta          jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX audit_events_at_idx ON audit_events (at DESC);
CREATE INDEX audit_events_action_idx ON audit_events (action, at DESC);

CREATE FUNCTION forbid_audit_change() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'audit_events is append-only';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER audit_events_append_only
    BEFORE UPDATE OR DELETE ON audit_events
    FOR EACH ROW EXECUTE FUNCTION forbid_audit_change();

CREATE TABLE idempotency_keys (
    user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    key         uuid NOT NULL,
    status_code smallint NOT NULL,
    response    jsonb NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, key)
);

-- P2
CREATE TABLE deletion_requests (
    id          uuid PRIMARY KEY,
    user_id     uuid NOT NULL REFERENCES users (id),
    status      text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'approved', 'rejected', 'done')),
    created_at  timestamptz NOT NULL DEFAULT now(),
    decided_at  timestamptz,
    decided_by  uuid REFERENCES users (id)
);

CREATE TABLE saved_needs (
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    need_id    uuid NOT NULL REFERENCES needs (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, need_id)
);

CREATE TABLE resource_offers (
    id           uuid PRIMARY KEY,
    need_id      uuid NOT NULL REFERENCES needs (id) ON DELETE CASCADE,
    offered_by   text NOT NULL CHECK (char_length(offered_by) BETWEEN 2 AND 80),
    organisation text CHECK (char_length(organisation) <= 120),
    quantity     smallint NOT NULL CHECK (quantity BETWEEN 1 AND 999),
    message      text CHECK (char_length(message) <= 300),
    created_at   timestamptz NOT NULL DEFAULT now()
);

-- =====================================================================
-- PART 2: FINAL DAY (migrate on 16 Dec 2026 only, one migration per feature)
-- =====================================================================

-- F7
CREATE TABLE paste_drafts (
    id             uuid PRIMARY KEY,
    project_id     uuid NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    owner_id       uuid NOT NULL REFERENCES users (id),
    input_redacted text NOT NULL,
    output         jsonb NOT NULL,
    model          text NOT NULL,
    created_at     timestamptz NOT NULL DEFAULT now()
);

-- F8
CREATE TABLE informant_sessions (
    id               uuid PRIMARY KEY,
    need_id          uuid NOT NULL REFERENCES needs (id) ON DELETE CASCADE,
    project_id       uuid NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    slug             text NOT NULL UNIQUE,
    topic            text NOT NULL CHECK (char_length(topic) BETWEEN 3 AND 120),
    place            text CHECK (char_length(place) <= 200),
    is_online        boolean NOT NULL DEFAULT false,
    online_link      text CHECK (online_link ~ '^https://'),
    starts_at        timestamptz NOT NULL,
    ends_at          timestamptz NOT NULL,
    slots            smallint NOT NULL CHECK (slots BETWEEN 1 AND 50),
    status           text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'closed')),
    consent_version  text NOT NULL,
    consent_why      text NOT NULL,
    consent_record   text NOT NULL,
    consent_retention text NOT NULL,
    consent_rights   text NOT NULL,
    retain_until     date NOT NULL,
    created_at       timestamptz NOT NULL DEFAULT now(),
    CHECK (starts_at < ends_at),
    CHECK (is_online OR place IS NOT NULL)
);

CREATE TABLE consents (
    id                 uuid PRIMARY KEY,
    session_id         uuid NOT NULL REFERENCES informant_sessions (id),
    project_id         uuid NOT NULL REFERENCES projects (id),
    code               text NOT NULL,                             -- INF-08
    consent_version    text NOT NULL,
    agreed_at          timestamptz NOT NULL,
    withdrawn_at       timestamptz,
    delete_by          date,
    receipt_token_hash bytea NOT NULL UNIQUE,
    UNIQUE (project_id, code)
);

-- F9
CREATE TABLE funding_goals (
    id            uuid PRIMARY KEY,
    need_id       uuid NOT NULL REFERENCES needs (id) ON DELETE CASCADE,
    project_id    uuid NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    title         text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
    purpose       text NOT NULL CHECK (char_length(purpose) <= 300),
    target_amount bigint NOT NULL CHECK (target_amount BETWEEN 10000 AND 1000000000),
    open_until    date NOT NULL,
    status        text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
    created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE pledges (
    id             uuid PRIMARY KEY,
    goal_id        uuid NOT NULL REFERENCES funding_goals (id) ON DELETE CASCADE,
    amount         bigint NOT NULL CHECK (amount BETWEEN 10000 AND 100000000),
    display_name   text CHECK (char_length(display_name) <= 80),
    anonymous      boolean NOT NULL DEFAULT false,
    supporter_type text NOT NULL CHECK (supporter_type IN ('alumni', 'lab', 'small_sponsor', 'other')),
    message        text CHECK (char_length(message) <= 200),
    simulated      boolean NOT NULL DEFAULT true CHECK (simulated = true),
    ip_hash        text,
    created_at     timestamptz NOT NULL DEFAULT now(),
    CHECK (anonymous OR display_name IS NOT NULL)
);
