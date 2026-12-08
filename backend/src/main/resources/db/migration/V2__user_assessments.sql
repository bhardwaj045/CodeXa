CREATE TABLE IF NOT EXISTS app_notifications (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    contest_id BIGINT,
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(40) NOT NULL DEFAULT 'CONTEST',
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_notification_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
ALTER TABLE app_notifications ADD COLUMN IF NOT EXISTS assessment_id BIGINT;

CREATE TABLE IF NOT EXISTS assessments (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    creator_id BIGINT NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_assessment_creator FOREIGN KEY (creator_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_assessment_creator_created ON assessments(creator_id, created_at);

CREATE TABLE IF NOT EXISTS assessment_sections (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    assessment_id BIGINT NOT NULL,
    title VARCHAR(160) NOT NULL,
    section_type VARCHAR(30) NOT NULL,
    section_order INT NOT NULL,
    CONSTRAINT fk_assessment_section_assessment FOREIGN KEY (assessment_id) REFERENCES assessments(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_assessment_section_order ON assessment_sections(assessment_id, section_order);

CREATE TABLE IF NOT EXISTS assessment_questions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    section_id BIGINT NOT NULL,
    question_order INT NOT NULL,
    prompt TEXT NOT NULL,
    options_json LONGTEXT,
    correct_option_index INT,
    starter_code LONGTEXT,
    language VARCHAR(40),
    points INT NOT NULL DEFAULT 1,
    CONSTRAINT fk_assessment_question_section FOREIGN KEY (section_id) REFERENCES assessment_sections(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_assessment_question_order ON assessment_questions(section_id, question_order);

CREATE TABLE IF NOT EXISTS assessment_assignments (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    assessment_id BIGINT NOT NULL,
    recipient_id BIGINT NOT NULL,
    CONSTRAINT uq_assessment_recipient UNIQUE (assessment_id, recipient_id),
    CONSTRAINT fk_assessment_assignment_assessment FOREIGN KEY (assessment_id) REFERENCES assessments(id) ON DELETE CASCADE,
    CONSTRAINT fk_assessment_assignment_recipient FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_assessment_assignment_recipient ON assessment_assignments(recipient_id);

CREATE TABLE IF NOT EXISTS assessment_submissions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    assessment_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    quiz_score INT NOT NULL DEFAULT 0,
    quiz_total_points INT NOT NULL DEFAULT 0,
    submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_assessment_submission_user UNIQUE (assessment_id, user_id),
    CONSTRAINT fk_assessment_submission_assessment FOREIGN KEY (assessment_id) REFERENCES assessments(id) ON DELETE CASCADE,
    CONSTRAINT fk_assessment_submission_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_assessment_submission_assessment ON assessment_submissions(assessment_id, submitted_at);

CREATE TABLE IF NOT EXISTS assessment_answers (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    submission_id BIGINT NOT NULL,
    question_id BIGINT NOT NULL,
    answer_text LONGTEXT,
    selected_option_index INT,
    correct BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT uq_assessment_answer_question UNIQUE (submission_id, question_id),
    CONSTRAINT fk_assessment_answer_submission FOREIGN KEY (submission_id) REFERENCES assessment_submissions(id) ON DELETE CASCADE,
    CONSTRAINT fk_assessment_answer_question FOREIGN KEY (question_id) REFERENCES assessment_questions(id) ON DELETE CASCADE
);
