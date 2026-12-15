-- Date: 2026-12-12
-- Purpose: WhatsApp messaging. message_templates maps each purpose (payment pending, payment
--          completed, quotation) to a template approved in Meta Business Manager; message_logs
--          records every send attempt per recipient and backs the duplicate-send guard.
-- Module / feature: Messages (WhatsApp Cloud API)
-- Matches: server/prisma/migrations/20261212000000_add_messages/migration.sql

-- CreateTable
CREATE TABLE `message_templates` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `company_id` INTEGER NOT NULL,
    `purpose` ENUM('PAYMENT_PENDING', 'PAYMENT_COMPLETED', 'QUOTATION') NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `meta_template_name` VARCHAR(191) NOT NULL,
    `language_code` VARCHAR(191) NOT NULL DEFAULT 'en',
    `body_text` TEXT NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `message_templates_company_id_purpose_idx`(`company_id`, `purpose`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `message_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `company_id` INTEGER NOT NULL,
    `purpose` ENUM('PAYMENT_PENDING', 'PAYMENT_COMPLETED', 'QUOTATION') NOT NULL,
    `template_id` INTEGER NOT NULL,
    `order_id` INTEGER NULL,
    `quotation_id` INTEGER NULL,
    `customer_id` INTEGER NULL,
    `recipient_name` VARCHAR(191) NULL,
    `recipient_phone` VARCHAR(191) NOT NULL,
    `status` ENUM('SENT', 'FAILED') NOT NULL,
    `provider_message_id` VARCHAR(191) NULL,
    `error_message` TEXT NULL,
    `sent_by_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `message_logs_company_id_created_at_idx`(`company_id`, `created_at`),
    INDEX `message_logs_purpose_order_id_idx`(`purpose`, `order_id`),
    INDEX `message_logs_purpose_quotation_id_idx`(`purpose`, `quotation_id`),
    INDEX `message_logs_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `message_templates` ADD CONSTRAINT `message_templates_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `message_logs` ADD CONSTRAINT `message_logs_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `message_logs` ADD CONSTRAINT `message_logs_template_id_fkey` FOREIGN KEY (`template_id`) REFERENCES `message_templates`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `message_logs` ADD CONSTRAINT `message_logs_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `message_logs` ADD CONSTRAINT `message_logs_quotation_id_fkey` FOREIGN KEY (`quotation_id`) REFERENCES `quotations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `message_logs` ADD CONSTRAINT `message_logs_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `message_logs` ADD CONSTRAINT `message_logs_sent_by_id_fkey` FOREIGN KEY (`sent_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- ROLLBACK:
-- ALTER TABLE `message_logs` DROP FOREIGN KEY `message_logs_sent_by_id_fkey`;
-- ALTER TABLE `message_logs` DROP FOREIGN KEY `message_logs_customer_id_fkey`;
-- ALTER TABLE `message_logs` DROP FOREIGN KEY `message_logs_quotation_id_fkey`;
-- ALTER TABLE `message_logs` DROP FOREIGN KEY `message_logs_order_id_fkey`;
-- ALTER TABLE `message_logs` DROP FOREIGN KEY `message_logs_template_id_fkey`;
-- ALTER TABLE `message_logs` DROP FOREIGN KEY `message_logs_company_id_fkey`;
-- ALTER TABLE `message_templates` DROP FOREIGN KEY `message_templates_company_id_fkey`;
-- DROP TABLE `message_logs`;
-- DROP TABLE `message_templates`;
