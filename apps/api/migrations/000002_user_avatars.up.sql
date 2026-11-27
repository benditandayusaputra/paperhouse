ALTER TABLE files DROP CONSTRAINT files_purpose_check;
ALTER TABLE files ADD CONSTRAINT files_purpose_check CHECK (purpose IN ('cv', 'evidence', 'avatar'));
ALTER TABLE users ADD COLUMN avatar_file_id uuid REFERENCES files (id);
