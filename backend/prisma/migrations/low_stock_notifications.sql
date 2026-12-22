-- Automated Low Stock Notification System Migration (MySQL 8.0+)
-- Adds variant-level alert cycle state and persistent admin_low_stock_notifications table.

DROP PROCEDURE IF EXISTS mc_migrate_low_stock_alerts;

DELIMITER $$
CREATE PROCEDURE mc_migrate_low_stock_alerts()
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ProductVariant' AND COLUMN_NAME = 'low_stock_alert_active'
  ) THEN
    ALTER TABLE `ProductVariant`
      ADD COLUMN `low_stock_alert_active` TINYINT(1) NOT NULL DEFAULT 0,
      ADD COLUMN `low_stock_alert_triggered_at` DATETIME(3) NULL;
  END IF;
END $$
DELIMITER ;

CALL mc_migrate_low_stock_alerts();
DROP PROCEDURE IF EXISTS mc_migrate_low_stock_alerts;

CREATE TABLE IF NOT EXISTS `admin_low_stock_notifications` (
  `id` VARCHAR(191) NOT NULL,
  `variant_id` VARCHAR(191) NOT NULL,
  `product_id` VARCHAR(191) NOT NULL,
  `product_name` VARCHAR(255) NOT NULL,
  `sku` VARCHAR(120) NOT NULL,
  `color_name` VARCHAR(100) NOT NULL,
  `size_name` VARCHAR(100) NOT NULL,
  `stock_quantity` INT NOT NULL,
  `threshold` INT NOT NULL DEFAULT 2,
  `is_read` TINYINT(1) NOT NULL DEFAULT 0,
  `read_at` DATETIME(3) NULL,
  `read_by_admin_id` VARCHAR(191) NULL,
  `email_status` VARCHAR(30) NOT NULL DEFAULT 'PENDING',
  `email_attempts` INT NOT NULL DEFAULT 0,
  `email_sent_at` DATETIME(3) NULL,
  `email_recipient` VARCHAR(500) NULL,
  `email_error` TEXT NULL,
  `target_url` VARCHAR(500) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `admin_low_stock_variant_idx` (`variant_id`),
  INDEX `admin_low_stock_product_idx` (`product_id`),
  INDEX `admin_low_stock_read_idx` (`is_read`),
  INDEX `admin_low_stock_email_status_idx` (`email_status`),
  INDEX `admin_low_stock_created_at_idx` (`created_at`),
  CONSTRAINT `admin_low_stock_variant_fk` FOREIGN KEY (`variant_id`) REFERENCES `ProductVariant`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `admin_low_stock_product_fk` FOREIGN KEY (`product_id`) REFERENCES `Product`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
