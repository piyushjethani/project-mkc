-- Dynamic About Us CMS Tables for Muskan Collection (MySQL 8+)

CREATE TABLE IF NOT EXISTS `about_page_settings` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `meta_title` VARCHAR(255) NULL,
  `meta_description` TEXT NULL,
  `og_image_url` TEXT NULL,
  `canonical_url` VARCHAR(500) NULL,
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `about_sections` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `section_name` VARCHAR(191) NOT NULL,
  `section_type` VARCHAR(80) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `subtitle` VARCHAR(255) NULL,
  `short_description` TEXT NULL,
  `detailed_description` LONGTEXT NULL,
  `content` JSON NULL,
  `layout_type` VARCHAR(60) NOT NULL DEFAULT 'text_only',
  `background_color` VARCHAR(60) NOT NULL DEFAULT 'default',
  `text_alignment` VARCHAR(20) NOT NULL DEFAULT 'center',
  `display_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `status` ENUM('draft', 'published') NOT NULL DEFAULT 'published',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `about_sections_display_order_idx` (`display_order`),
  INDEX `about_sections_status_active_idx` (`status`, `is_active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `about_section_media` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `section_id` INT NULL,
  `category` VARCHAR(80) NOT NULL DEFAULT 'gallery',
  `media_type` ENUM('image', 'video') NOT NULL DEFAULT 'image',
  `media_url` TEXT NOT NULL,
  `cloudinary_public_id` VARCHAR(255) NULL,
  `thumbnail_url` TEXT NULL,
  `title` VARCHAR(255) NULL,
  `caption` TEXT NULL,
  `alt_text` VARCHAR(255) NULL,
  `is_featured` TINYINT(1) NOT NULL DEFAULT 0,
  `display_order` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `about_section_media_section_order_idx` (`section_id`, `display_order`),
  INDEX `about_section_media_category_idx` (`category`),
  INDEX `about_section_media_type_idx` (`media_type`),
  CONSTRAINT `about_section_media_section_fk` FOREIGN KEY (`section_id`) REFERENCES `about_sections`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `about_pillars` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `section_id` INT NULL,
  `icon_name` VARCHAR(80) NOT NULL DEFAULT 'Sparkles',
  `image_url` TEXT NULL,
  `bg_image_url` TEXT NULL,
  `title` VARCHAR(191) NOT NULL,
  `short_description` TEXT NOT NULL,
  `detailed_description` TEXT NULL,
  `display_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `about_pillars_section_order_idx` (`section_id`, `display_order`),
  INDEX `about_pillars_active_idx` (`is_active`),
  CONSTRAINT `about_pillars_section_fk` FOREIGN KEY (`section_id`) REFERENCES `about_sections`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `about_journey_milestones` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `section_id` INT NULL,
  `year` VARCHAR(40) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `subtitle` VARCHAR(255) NULL,
  `description` TEXT NOT NULL,
  `image_url` TEXT NULL,
  `video_url` TEXT NULL,
  `display_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `about_milestones_section_order_idx` (`section_id`, `display_order`),
  INDEX `about_milestones_active_idx` (`is_active`),
  CONSTRAINT `about_milestones_section_fk` FOREIGN KEY (`section_id`) REFERENCES `about_sections`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `about_brand_values` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `section_id` INT NULL,
  `icon_name` VARCHAR(80) NOT NULL DEFAULT 'ShieldCheck',
  `image_url` TEXT NULL,
  `title` VARCHAR(191) NOT NULL,
  `description` TEXT NOT NULL,
  `display_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `about_values_section_order_idx` (`section_id`, `display_order`),
  INDEX `about_values_active_idx` (`is_active`),
  CONSTRAINT `about_values_section_fk` FOREIGN KEY (`section_id`) REFERENCES `about_sections`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
