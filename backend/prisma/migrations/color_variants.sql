-- Color-wise parent-child variant metadata migration (idempotent)
CREATE TABLE IF NOT EXISTS `ProductColorVariant` (
  `id` VARCHAR(191) NOT NULL,
  `productId` VARCHAR(191) NOT NULL,
  `colorId` VARCHAR(191) NOT NULL,
  `title` VARCHAR(191) NOT NULL,
  `slug` VARCHAR(191) NOT NULL,
  `shortDescription` TEXT NULL,
  `displayOrder` INT NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

  UNIQUE INDEX `ProductColorVariant_slug_key`(`slug`),
  UNIQUE INDEX `ProductColorVariant_productId_colorId_key`(`productId`, `colorId`),
  INDEX `ProductColorVariant_productId_idx`(`productId`),
  INDEX `ProductColorVariant_colorId_idx`(`colorId`),
  INDEX `ProductColorVariant_slug_idx`(`slug`),
  PRIMARY KEY (`id`),
  CONSTRAINT `ProductColorVariant_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ProductColorVariant_colorId_fkey` FOREIGN KEY (`colorId`) REFERENCES `Color`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
