-- Customer Marketing Consent Tracking Migration (MySQL 8.0+)
-- Preserves all existing NULL / false consent values without mutating them.

DROP PROCEDURE IF EXISTS mc_migrate_customer_consent_tracking;

DELIMITER $$
CREATE PROCEDURE mc_migrate_customer_consent_tracking()
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Customer' AND COLUMN_NAME = 'email_consent_at'
  ) THEN
    ALTER TABLE `Customer`
      ADD COLUMN `email_consent_at` DATETIME(3) NULL,
      ADD COLUMN `whatsapp_consent_at` DATETIME(3) NULL,
      ADD COLUMN `consent_source` VARCHAR(60) NULL;
  END IF;
END $$
DELIMITER ;

CALL mc_migrate_customer_consent_tracking();
DROP PROCEDURE IF EXISTS mc_migrate_customer_consent_tracking;
