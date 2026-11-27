ALTER TABLE users DROP COLUMN avatar_file_id;
DELETE FROM files WHERE purpose = 'avatar';
ALTER TABLE files DROP CONSTRAINT files_purpose_check;
ALTER TABLE files ADD CONSTRAINT files_purpose_check CHECK (purpose IN ('cv', 'evidence'));
