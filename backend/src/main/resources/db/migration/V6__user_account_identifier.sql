ALTER TABLE users ADD COLUMN account_id VARCHAR(36);
UPDATE users
SET account_id = CONCAT('CX-', REPLACE(UUID(), '-', ''))
WHERE account_id IS NULL;
ALTER TABLE users MODIFY COLUMN account_id VARCHAR(36) NOT NULL;
CREATE UNIQUE INDEX uq_users_account_id ON users(account_id);
