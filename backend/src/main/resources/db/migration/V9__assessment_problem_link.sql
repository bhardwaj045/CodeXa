ALTER TABLE assessment_questions
    ADD COLUMN IF NOT EXISTS problem_id BIGINT NULL;
