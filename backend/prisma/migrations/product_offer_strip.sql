-- Add per-product coupon/offer strip controls on Product table (MySQL 8.0+)
-- Both columns are nullable so existing products continue using the active store coupon automatically.

DROP PROCEDURE IF EXISTS `_apply_product_offer_strip_migration`;
DELIMITER $$
CREATE PROCEDURE `_apply_product_offer_strip_migration`()
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Product' AND COLUMN_NAME = 'offer_coupon_code'
  ) THEN
    ALTER TABLE `Product` ADD COLUMN `offer_coupon_code` VARCHAR(100) NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Product' AND COLUMN_NAME = 'offer_strip_text'
  ) THEN
    ALTER TABLE `Product` ADD COLUMN `offer_strip_text` VARCHAR(255) NULL;
  END IF;
END $$
DELIMITER ;

CALL `_apply_product_offer_strip_migration`();
DROP PROCEDURE IF EXISTS `_apply_product_offer_strip_migration`;
