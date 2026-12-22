-- Google OAuth & Customer Profile Metadata Migration (MySQL 8.0+)
-- Adds avatar_url and auth_provider columns to existing `users` table (idempotent).
-- Preserves all existing records and strictly keeps role separation (`user` | `admin`).

DROP PROCEDURE IF EXISTS `_apply_google_oauth_profile_migration`;
DELIMITER $$
CREATE PROCEDURE `_apply_google_oauth_profile_migration`()
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'avatar_url'
  ) THEN
    ALTER TABLE `users` ADD COLUMN `avatar_url` VARCHAR(1000) NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'auth_provider'
  ) THEN
    ALTER TABLE `users` ADD COLUMN `auth_provider` VARCHAR(40) NOT NULL DEFAULT 'email';
  END IF;
END $$
DELIMITER ;

CALL `_apply_google_oauth_profile_migration`();
DROP PROCEDURE IF EXISTS `_apply_google_oauth_profile_migration`;
