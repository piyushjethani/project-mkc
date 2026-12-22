-- Muskan Collection: WhatsApp OTP & Email OTP Authentication Migration (MySQL 8.0+)
-- Adds otp_challenges, auth_audit_logs, and phone verification flags without breaking existing records.

DROP PROCEDURE IF EXISTS `_apply_whatsapp_email_otp_migration`;
DELIMITER $$
CREATE PROCEDURE `_apply_whatsapp_email_otp_migration`()
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'phone_verified'
  ) THEN
    ALTER TABLE `users` ADD COLUMN `phone_verified` TINYINT(1) NOT NULL DEFAULT 0;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Customer' AND COLUMN_NAME = 'phone_verified'
  ) THEN
    ALTER TABLE `Customer` ADD COLUMN `phone_verified` TINYINT(1) NOT NULL DEFAULT 0;
  END IF;

  CREATE TABLE IF NOT EXISTS `otp_challenges` (
    `id` VARCHAR(191) NOT NULL,
    `channel` VARCHAR(20) NOT NULL DEFAULT 'WHATSAPP',
    `purpose` VARCHAR(32) NOT NULL,
    `identifier` VARCHAR(191) NOT NULL,
    `otp_hash` VARCHAR(128) NOT NULL,
    `attempt_count` INT NOT NULL DEFAULT 0,
    `max_attempts` INT NOT NULL DEFAULT 5,
    `resend_count` INT NOT NULL DEFAULT 0,
    `expires_at` DATETIME(3) NOT NULL,
    `verified_at` DATETIME(3) NULL,
    `consumed_at` DATETIME(3) NULL,
    `reset_token_jti` VARCHAR(128) NULL,
    `reset_used_at` DATETIME(3) NULL,
    `provider_message_id` VARCHAR(191) NULL,
    `metadata` JSON NULL,
    `ip_address` VARCHAR(64) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    INDEX `idx_otp_lookup` (`channel`, `purpose`, `identifier`, `created_at`),
    INDEX `idx_otp_expires` (`expires_at`),
    INDEX `idx_otp_reset_jti` (`reset_token_jti`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

  CREATE TABLE IF NOT EXISTS `auth_audit_logs` (
    `id` VARCHAR(191) NOT NULL,
    `event_type` VARCHAR(64) NOT NULL,
    `channel` VARCHAR(20) NULL,
    `purpose` VARCHAR(32) NULL,
    `identifier_masked` VARCHAR(191) NULL,
    `user_id` INT NULL,
    `customer_id` VARCHAR(191) NULL,
    `status` VARCHAR(24) NOT NULL,
    `detail` VARCHAR(255) NULL,
    `ip_address` VARCHAR(64) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    INDEX `idx_auth_audit_event` (`event_type`, `created_at`),
    INDEX `idx_auth_audit_user` (`user_id`, `created_at`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
END $$
DELIMITER ;

CALL `_apply_whatsapp_email_otp_migration`();
DROP PROCEDURE IF EXISTS `_apply_whatsapp_email_otp_migration`;
