-- Lifetime Persistent User Sessions Migration
-- Supports indefinite login sessions with hashed refresh tokens, rotation, reuse detection, and revocation.

ALTER TABLE `users`
  ADD COLUMN IF NOT EXISTS `is_disabled` BOOLEAN NOT NULL DEFAULT FALSE AFTER `role`;

CREATE TABLE IF NOT EXISTS `user_sessions` (
  `id` VARCHAR(191) NOT NULL,
  `user_id` INT NULL,
  `customer_id` VARCHAR(191) NULL,
  `token_hash` VARCHAR(64) NOT NULL,
  `previous_token_hash` VARCHAR(64) NULL,
  `family_id` VARCHAR(64) NOT NULL,
  `user_agent` VARCHAR(500) NULL,
  `ip_address` VARCHAR(64) NULL,
  `rotated_at` DATETIME(3) NULL,
  `revoked_at` DATETIME(3) NULL,
  `revoked_reason` VARCHAR(120) NULL,
  `last_used_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `user_sessions_token_hash_key` (`token_hash`),
  INDEX `user_sessions_user_id_idx` (`user_id`),
  INDEX `user_sessions_customer_id_idx` (`customer_id`),
  INDEX `user_sessions_family_id_idx` (`family_id`),
  INDEX `user_sessions_prev_token_hash_idx` (`previous_token_hash`),
  INDEX `user_sessions_revoked_at_idx` (`revoked_at`),
  CONSTRAINT `user_sessions_user_id_fkey`
    FOREIGN KEY (`user_id`) REFERENCES `users`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `user_sessions_customer_id_fkey`
    FOREIGN KEY (`customer_id`) REFERENCES `customer`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
