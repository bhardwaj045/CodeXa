ALTER TABLE assessments ADD COLUMN IF NOT EXISTS start_time TIMESTAMP;
ALTER TABLE assessments ADD COLUMN IF NOT EXISTS duration_minutes INT;
ALTER TABLE assessments ADD COLUMN IF NOT EXISTS max_start_delay_minutes INT;
ALTER TABLE assessments ADD COLUMN IF NOT EXISTS proctored BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE assessments ADD COLUMN IF NOT EXISTS max_proctor_warnings INT NOT NULL DEFAULT 5;

ALTER TABLE assessment_questions ADD COLUMN IF NOT EXISTS expected_answer LONGTEXT;

ALTER TABLE assessment_assignments ADD COLUMN IF NOT EXISTS started_at TIMESTAMP;
ALTER TABLE assessment_assignments ADD COLUMN IF NOT EXISTS proctor_warnings_count INT NOT NULL DEFAULT 0;
ALTER TABLE assessment_assignments ADD COLUMN IF NOT EXISTS proctor_logs_json LONGTEXT;

ALTER TABLE assessment_submissions ADD COLUMN IF NOT EXISTS ai_graded_score INT NOT NULL DEFAULT 0;
ALTER TABLE assessment_submissions ADD COLUMN IF NOT EXISTS ai_total_points INT NOT NULL DEFAULT 0;
ALTER TABLE assessment_submissions ADD COLUMN IF NOT EXISTS total_score INT NOT NULL DEFAULT 0;
ALTER TABLE assessment_submissions ADD COLUMN IF NOT EXISTS total_possible_points INT NOT NULL DEFAULT 0;
ALTER TABLE assessment_submissions ADD COLUMN IF NOT EXISTS proctor_warnings_count INT NOT NULL DEFAULT 0;
ALTER TABLE assessment_submissions ADD COLUMN IF NOT EXISTS proctor_logs_json LONGTEXT;
ALTER TABLE assessment_submissions ADD COLUMN IF NOT EXISTS started_at TIMESTAMP;
ALTER TABLE assessment_submissions ADD COLUMN IF NOT EXISTS auto_submitted BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE assessment_submissions ADD COLUMN IF NOT EXISTS email_result_sent BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE assessment_answers ADD COLUMN IF NOT EXISTS awarded_points INT NOT NULL DEFAULT 0;
ALTER TABLE assessment_answers ADD COLUMN IF NOT EXISTS max_points INT NOT NULL DEFAULT 0;
ALTER TABLE assessment_answers ADD COLUMN IF NOT EXISTS ai_verdict VARCHAR(20);
ALTER TABLE assessment_answers ADD COLUMN IF NOT EXISTS ai_feedback TEXT;
ALTER TABLE assessment_answers ADD COLUMN IF NOT EXISTS graded_by_ai BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS assessment_email_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    assessment_id BIGINT NOT NULL,
    recipient_email VARCHAR(255) NOT NULL,
    email_type VARCHAR(30) NOT NULL,
    subject VARCHAR(250) NOT NULL,
    body TEXT NOT NULL,
    exam_url VARCHAR(500),
    delivered_via_smtp BOOLEAN NOT NULL DEFAULT FALSE,
    sent_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_assessment_email_assessment ON assessment_email_logs(assessment_id, sent_at);
