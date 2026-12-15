-- CreateTable
CREATE TABLE `whatsapp_settings` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `company_id` INTEGER NOT NULL,
    `phone_number_id` VARCHAR(191) NOT NULL,
    `access_token_encrypted` TEXT NOT NULL,
    `api_version` VARCHAR(191) NOT NULL DEFAULT 'v21.0',
    `default_country_code` VARCHAR(191) NOT NULL DEFAULT '91',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `whatsapp_settings_company_id_key`(`company_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `whatsapp_settings` ADD CONSTRAINT `whatsapp_settings_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
