-- Add product-level toggle to show/hide discount & offer strip on storefront screen (MySQL 8.0+)
-- Default 1 (true) preserves all existing products' current storefront display.

DROP PROCEDURE IF EXISTS `_apply_product_discount_visibility_migration`;
DELIMITER $$
CREATE PROCEDURE `_apply_product_discount_visibility_migration`()
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Product' AND COLUMN_NAME = 'show_discount_on_screen'
  ) THEN
    ALTER TABLE `Product` ADD COLUMN `show_discount_on_screen` TINYINT(1) NOT NULL DEFAULT 1;
  END IF;
END $$
DELIMITER ;

CALL `_apply_product_discount_visibility_migration`();
DROP PROCEDURE IF EXISTS `_apply_product_discount_visibility_migration`;
