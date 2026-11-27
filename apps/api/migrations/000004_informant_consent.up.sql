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
CREATE INDEX informant_sessions_need_idx ON informant_sessions (need_id);
CREATE INDEX consents_session_idx ON consents (session_id);
