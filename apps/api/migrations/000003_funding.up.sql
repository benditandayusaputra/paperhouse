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
CREATE INDEX pledges_goal_idx ON pledges (goal_id, created_at DESC);
CREATE INDEX funding_goals_need_idx ON funding_goals (need_id);
