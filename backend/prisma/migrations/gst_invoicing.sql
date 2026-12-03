-- =============================================================================
-- Muskan Collection — GST Tax Invoicing Migration (MySQL 8.x, InnoDB, utf8mb4)
-- =============================================================================

SET NAMES utf8mb4;

-- 1. Product & Category GST columns
ALTER TABLE `Category`
  ADD COLUMN IF NOT EXISTS `hsn_code` VARCHAR(32) NOT NULL DEFAULT '6204',
  ADD COLUMN IF NOT EXISTS `gst_rate` DECIMAL(5, 2) NOT NULL DEFAULT 5.00;

ALTER TABLE `Product`
  ADD COLUMN IF NOT EXISTS `hsn_code` VARCHAR(32) NOT NULL DEFAULT '6204',
  ADD COLUMN IF NOT EXISTS `gst_rate` DECIMAL(5, 2) NOT NULL DEFAULT 5.00;

-- 2. Order & OrderItem snapshot columns
ALTER TABLE `Order`
  ADD COLUMN IF NOT EXISTS `billing_address` TEXT NULL,
  ADD COLUMN IF NOT EXISTS `customer_gstin` VARCHAR(20) NULL;

ALTER TABLE `OrderItem`
  ADD COLUMN IF NOT EXISTS `hsn_code` VARCHAR(32) NOT NULL DEFAULT '6204',
  ADD COLUMN IF NOT EXISTS `gst_rate` DECIMAL(5, 2) NOT NULL DEFAULT 5.00;

-- 3. Store Settings (Admin-editable Invoice Header & Terms)
CREATE TABLE IF NOT EXISTS `store_settings` (
  `id` VARCHAR(64) NOT NULL DEFAULT 'default',
  `business_name` VARCHAR(255) NOT NULL DEFAULT 'MUSKAN COLLECTION',
  `address` VARCHAR(500) NOT NULL DEFAULT 'Shop No. 13 & 26, D Plaza, Azad Chowk',
  `city` VARCHAR(120) NOT NULL DEFAULT 'Bhilwara',
  `pincode` VARCHAR(20) NOT NULL DEFAULT '311001',
  `gstin` VARCHAR(20) NOT NULL DEFAULT '08AFIPJ8349C1ZC',
  `state` VARCHAR(120) NOT NULL DEFAULT 'Rajasthan',
  `state_code` VARCHAR(8) NOT NULL DEFAULT '08',
  `phone_1` VARCHAR(32) NOT NULL DEFAULT '98293-56967',
  `phone_2` VARCHAR(32) NOT NULL DEFAULT '92146-33654',
  `logo_path` VARCHAR(500) NULL,
  `signature_path` VARCHAR(500) NULL,
  `invoice_terms` TEXT NOT NULL,
  `invoice_prefix` VARCHAR(16) NOT NULL DEFAULT 'MC',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Sequential Financial-Year Invoice Counters (FOR UPDATE locking)
CREATE TABLE IF NOT EXISTS `invoice_counters` (
  `financial_year` VARCHAR(16) NOT NULL,
  `last_number` INT NOT NULL DEFAULT 3004,
  `credit_note_last_number` INT NOT NULL DEFAULT 0,
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`financial_year`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Immutable GST Invoices
CREATE TABLE IF NOT EXISTS `invoices` (
  `id` VARCHAR(191) NOT NULL,
  `order_id` VARCHAR(191) NOT NULL,
  `invoice_number` VARCHAR(64) NOT NULL,
  `invoice_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `financial_year` VARCHAR(16) NOT NULL,
  `customer_snapshot` JSON NOT NULL,
  `billing_address_snapshot` JSON NOT NULL,
  `shipping_address_snapshot` JSON NOT NULL,
  `items_snapshot` JSON NOT NULL,
  `tax_summary` JSON NOT NULL,
  `subtotal_paise` BIGINT NOT NULL,
  `discount_paise` BIGINT NOT NULL DEFAULT 0,
  `shipping_paise` BIGINT NOT NULL DEFAULT 0,
  `gst_total_paise` BIGINT NOT NULL,
  `net_amount_paise` BIGINT NOT NULL,
  `pdf_path` VARCHAR(500) NULL,
  `email_status` ENUM('PENDING', 'SENT', 'FAILED') NOT NULL DEFAULT 'PENDING',
  `email_attempts` INT NOT NULL DEFAULT 0,
  `email_sent_at` DATETIME(3) NULL,
  `last_error` TEXT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `invoices_order_id_key` (`order_id`),
  UNIQUE KEY `invoices_invoice_number_key` (`invoice_number`),
  INDEX `invoices_order_id_idx` (`order_id`),
  INDEX `invoices_invoice_number_idx` (`invoice_number`),
  INDEX `invoices_created_at_idx` (`created_at`),
  CONSTRAINT `invoices_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `Order` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Credit Notes for Cancelled / Returned Invoiced Orders
CREATE TABLE IF NOT EXISTS `credit_notes` (
  `id` VARCHAR(191) NOT NULL,
  `invoice_id` VARCHAR(191) NOT NULL,
  `order_id` VARCHAR(191) NOT NULL,
  `credit_note_number` VARCHAR(64) NOT NULL,
  `issued_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `financial_year` VARCHAR(16) NOT NULL,
  `reason` TEXT NOT NULL,
  `amount_paise` BIGINT NOT NULL,
  `tax_summary` JSON NOT NULL,
  `pdf_path` VARCHAR(500) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `credit_notes_order_id_key` (`order_id`),
  UNIQUE KEY `credit_notes_credit_note_number_key` (`credit_note_number`),
  INDEX `credit_notes_invoice_id_idx` (`invoice_id`),
  INDEX `credit_notes_credit_note_number_idx` (`credit_note_number`),
  CONSTRAINT `credit_notes_invoice_id_fkey` FOREIGN KEY (`invoice_id`) REFERENCES `invoices` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `credit_notes_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `Order` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Async Invoice & Email Retry Jobs Queue
CREATE TABLE IF NOT EXISTS `invoice_jobs` (
  `id` VARCHAR(191) NOT NULL,
  `order_id` VARCHAR(191) NOT NULL,
  `type` VARCHAR(32) NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'PENDING',
  `attempts` INT NOT NULL DEFAULT 0,
  `next_run_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `last_error` TEXT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `invoice_jobs_order_id_type_key` (`order_id`, `type`),
  INDEX `invoice_jobs_status_next_run_at_idx` (`status`, `next_run_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Default Seeds
INSERT INTO `store_settings` (
  `id`, `business_name`, `address`, `city`, `pincode`, `gstin`, `state`, `state_code`,
  `phone_1`, `phone_2`, `logo_path`, `invoice_terms`, `invoice_prefix`
) VALUES (
  'default',
  'MUSKAN COLLECTION',
  'Shop No. 13 & 26, D Plaza, Azad Chowk',
  'Bhilwara',
  '311001',
  '08AFIPJ8349C1ZC',
  'Rajasthan',
  '08',
  '98293-56967',
  '92146-33654',
  'frontend/public/logo/brand-emblem.jpg',
  'Goods once sold will not be exchanged unless found with manufacturing defect before use.\nAll subject to Bhilwara jurisdiction only.\nE&OE',
  'MC'
) ON DUPLICATE KEY UPDATE `id` = `id`;

INSERT INTO `invoice_counters` (`financial_year`, `last_number`, `credit_note_last_number`)
VALUES ('2026-27', 3004, 0)
ON DUPLICATE KEY UPDATE `financial_year` = `financial_year`;
