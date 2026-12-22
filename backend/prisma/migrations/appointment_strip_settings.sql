-- Add admin-editable Store Appointment ticket banner settings on ShopSettings (MySQL 8.0+)
-- Defaults preserve the existing banner shown on product detail pages.

DROP PROCEDURE IF EXISTS `_apply_appointment_strip_migration`;
DELIMITER $$
CREATE PROCEDURE `_apply_appointment_strip_migration`()
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ShopSettings' AND COLUMN_NAME = 'appointment_strip_enabled'
  ) THEN
    ALTER TABLE `ShopSettings` ADD COLUMN `appointment_strip_enabled` TINYINT(1) NOT NULL DEFAULT 1;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ShopSettings' AND COLUMN_NAME = 'appointment_strip_title'
  ) THEN
    ALTER TABLE `ShopSettings` ADD COLUMN `appointment_strip_title` VARCHAR(120) NOT NULL DEFAULT 'Book a Store Appointment';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ShopSettings' AND COLUMN_NAME = 'appointment_strip_phone'
  ) THEN
    ALTER TABLE `ShopSettings` ADD COLUMN `appointment_strip_phone` VARCHAR(40) NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ShopSettings' AND COLUMN_NAME = 'appointment_strip_hours'
  ) THEN
    ALTER TABLE `ShopSettings` ADD COLUMN `appointment_strip_hours` VARCHAR(160) NOT NULL DEFAULT 'Monday to Saturday, 10:00 AM–7:00 PM.';
  END IF;
END $$
DELIMITER ;

CALL `_apply_appointment_strip_migration`();
DROP PROCEDURE IF EXISTS `_apply_appointment_strip_migration`;
