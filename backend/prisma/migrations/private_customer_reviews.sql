-- Private Customer Review Management System Migration (MySQL 8.0+)
-- Preserves existing Review rows while adding customer/order linkage, images, status, and admin notes/reply.

DROP PROCEDURE IF EXISTS mc_migrate_private_reviews;

DELIMITER $$
CREATE PROCEDURE mc_migrate_private_reviews()
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Review' AND COLUMN_NAME = 'customer_id'
  ) THEN
    ALTER TABLE `Review`
      ADD COLUMN `customer_id` VARCHAR(191) NULL,
      ADD COLUMN `order_id` VARCHAR(191) NULL,
      ADD COLUMN `order_item_id` VARCHAR(191) NULL,
      ADD COLUMN `customer_email` VARCHAR(191) NULL,
      ADD COLUMN `images` JSON NULL,
      ADD COLUMN `status` ENUM('NEW', 'VIEWED', 'RESPONDED', 'ARCHIVED') NOT NULL DEFAULT 'NEW',
      ADD COLUMN `admin_notes` TEXT NULL,
      ADD COLUMN `admin_reply` TEXT NULL,
      ADD COLUMN `viewed_at` DATETIME(3) NULL,
      ADD COLUMN `responded_at` DATETIME(3) NULL,
      ADD COLUMN `archived_at` DATETIME(3) NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Review' AND INDEX_NAME = 'review_customer_order_product_unique'
  ) THEN
    ALTER TABLE `Review`
      ADD UNIQUE INDEX `review_customer_order_product_unique` (`customer_id`, `order_id`, `productId`),
      ADD INDEX `Review_customer_id_idx` (`customer_id`),
      ADD INDEX `Review_order_id_idx` (`order_id`),
      ADD INDEX `Review_status_idx` (`status`),
      ADD INDEX `Review_rating_idx` (`rating`);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.TABLE_CONSTRAINTS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Review' AND CONSTRAINT_NAME = 'Review_customer_id_fkey'
  ) THEN
    ALTER TABLE `Review`
      ADD CONSTRAINT `Review_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `Customer`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
      ADD CONSTRAINT `Review_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `Order`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$
DELIMITER ;

CALL mc_migrate_private_reviews();
DROP PROCEDURE IF EXISTS mc_migrate_private_reviews;
