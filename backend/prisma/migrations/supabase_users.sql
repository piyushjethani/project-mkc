-- ============================================================================
-- MUSKAN COLLECTION — SUPABASE AUTH MIRROR USERS TABLE (MySQL 8.x, InnoDB)
-- Standalone SQL migration matching Prisma `User` (`users`) model.
-- ============================================================================

CREATE TABLE IF NOT EXISTS `users` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `supabase_uid` VARCHAR(191) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `full_name` VARCHAR(191) NOT NULL,
  `phone` VARCHAR(20) NULL,
  `role` ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_supabase_uid_key` (`supabase_uid`),
  UNIQUE KEY `users_email_key` (`email`),
  KEY `users_role_idx` (`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Make `Customer.phone` nullable so Supabase email-only registrants can also
-- receive a linked Customer profile for Orders, Addresses, and GST Invoices.
-- (In MySQL UNIQUE allows multiple NULL rows.)
ALTER TABLE `Customer` MODIFY COLUMN `phone` VARCHAR(191) NULL;

-- Example: Promote an existing registered user to Admin manually in MySQL:
-- UPDATE `users` SET `role` = 'admin' WHERE `email` = 'admin@muskancollection.com';
