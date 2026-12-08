ALTER TABLE assessment_questions ADD COLUMN IF NOT EXISTS correct_option_indices_json LONGTEXT;
ALTER TABLE assessment_questions ADD COLUMN IF NOT EXISTS allow_multiple_answers BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE assessment_answers ADD COLUMN IF NOT EXISTS selected_option_indices_json LONGTEXT;
