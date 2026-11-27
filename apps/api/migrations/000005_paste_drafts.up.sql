CREATE TABLE paste_drafts (
    id             uuid PRIMARY KEY,
    project_id     uuid NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    owner_id       uuid NOT NULL REFERENCES users (id),
    input_redacted text NOT NULL,
    output         jsonb NOT NULL,
    model          text NOT NULL,
    created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX paste_drafts_owner_idx ON paste_drafts (owner_id, created_at DESC);
