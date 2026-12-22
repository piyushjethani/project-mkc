-- Admin-Controlled Shipping & Delivery Charge Management System Migration (MySQL 8.0+)
-- Preserves all existing records and NimbusPost courier columns.
-- Note: Reuses existing `ShopSettings.freeShippingThreshold`, `ShopSettings.standardShippingCharge`,
--       `ShopSettings.updatedAt`, `Order.subtotal`, `Order.deliveryCharge`, and `Order.total`.

DROP PROCEDURE IF EXISTS `_apply_shipping_delivery_migration`;
DELIMITER $$
CREATE PROCEDURE `_apply_shipping_delivery_migration`()
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ShopSettings' AND COLUMN_NAME = 'default_delivery_charge'
  ) THEN
    ALTER TABLE `ShopSettings` ADD COLUMN `default_delivery_charge` DECIMAL(10, 2) NOT NULL DEFAULT 80.00;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ShopSettings' AND COLUMN_NAME = 'free_shipping_enabled'
  ) THEN
    ALTER TABLE `ShopSettings` ADD COLUMN `free_shipping_enabled` TINYINT(1) NOT NULL DEFAULT 1;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ShopSettings' AND COLUMN_NAME = 'shipping_charge_mode'
  ) THEN
    ALTER TABLE `ShopSettings` ADD COLUMN `shipping_charge_mode` VARCHAR(20) NOT NULL DEFAULT 'PER_UNIT';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Product' AND COLUMN_NAME = 'apply_delivery_charge'
  ) THEN
    ALTER TABLE `Product` ADD COLUMN `apply_delivery_charge` TINYINT(1) NOT NULL DEFAULT 1;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Product' AND COLUMN_NAME = 'free_delivery'
  ) THEN
    ALTER TABLE `Product` ADD COLUMN `free_delivery` TINYINT(1) NOT NULL DEFAULT 0;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Order' AND COLUMN_NAME = 'shipping_settings_snapshot'
  ) THEN
    ALTER TABLE `Order` ADD COLUMN `shipping_settings_snapshot` JSON NULL;
  END IF;
END $$
DELIMITER ;

CALL `_apply_shipping_delivery_migration`();
DROP PROCEDURE IF EXISTS `_apply_shipping_delivery_migration`;
