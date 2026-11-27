ALTER TABLE files DROP CONSTRAINT files_purpose_check;
ALTER TABLE files ADD CONSTRAINT files_purpose_check CHECK (purpose IN ('cv', 'evidence', 'avatar', 'cover'));
ALTER TABLE projects ADD COLUMN cover_file_id uuid REFERENCES files (id);
