ALTER TABLE applications ADD COLUMN decline_reason text CHECK (decline_reason IS NULL OR char_length(decline_reason) BETWEEN 5 AND 500);
