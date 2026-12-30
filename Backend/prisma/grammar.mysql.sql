-- CreateTable
CREATE TABLE `GrammarTopic` (
    `id` VARCHAR(191) NOT NULL,
    `title` LONGTEXT NOT NULL,
    `position` INTEGER NOT NULL,
    `published` BOOLEAN NOT NULL DEFAULT false,
    `hash` VARCHAR(191) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GrammarLesson` (
    `id` VARCHAR(191) NOT NULL,
    `title` LONGTEXT NOT NULL,
    `position` INTEGER NOT NULL,
    `topicId` VARCHAR(191) NOT NULL,
    `theoryJson` LONGTEXT NOT NULL,
    `minutes` INTEGER NOT NULL,
    `hash` VARCHAR(191) NULL,
    `published` BOOLEAN NOT NULL DEFAULT false,
    `deleted` BOOLEAN NOT NULL DEFAULT false,

    INDEX `GrammarLesson_topicId_position_idx`(`topicId`, `position`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GrammarSource` (
    `id` VARCHAR(191) NOT NULL,
    `metadataJson` LONGTEXT NOT NULL,
    `hash` VARCHAR(191) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GrammarRevision` (
    `id` VARCHAR(191) NOT NULL,
    `bodyJson` LONGTEXT NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GrammarQuestion` (
    `id` VARCHAR(191) NOT NULL,
    `topicId` VARCHAR(191) NOT NULL,
    `lessonId` VARCHAR(191) NULL,
    `revisionId` VARCHAR(191) NOT NULL,
    `source` BOOLEAN NOT NULL,
    `ocr` BOOLEAN NOT NULL,
    `duplicate` BOOLEAN NOT NULL,
    `missing` BOOLEAN NOT NULL,
    `approved` BOOLEAN NOT NULL DEFAULT false,
    `published` BOOLEAN NOT NULL DEFAULT false,
    `hash` VARCHAR(191) NULL,

    INDEX `GrammarQuestion_published_topicId_idx`(`published`, `topicId`),
    INDEX `GrammarQuestion_lessonId_idx`(`lessonId`),
    INDEX `GrammarQuestion_source_approved_idx`(`source`, `approved`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GrammarSet` (
    `id` VARCHAR(191) NOT NULL,
    `topicId` VARCHAR(191) NOT NULL,
    `lessonId` VARCHAR(191) NULL,
    `title` LONGTEXT NOT NULL,
    `exam` BOOLEAN NOT NULL,
    `seconds` INTEGER NULL,
    `source` BOOLEAN NOT NULL,
    `metadataJson` LONGTEXT NULL,
    `hash` VARCHAR(191) NULL,
    `published` BOOLEAN NOT NULL DEFAULT false,

    INDEX `GrammarSet_topicId_exam_idx`(`topicId`, `exam`),
    INDEX `GrammarSet_lessonId_idx`(`lessonId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GrammarItem` (
    `setId` VARCHAR(191) NOT NULL,
    `questionId` VARCHAR(191) NOT NULL,
    `position` INTEGER NOT NULL,
    `points` DOUBLE NOT NULL,

    INDEX `GrammarItem_questionId_idx`(`questionId`),
    PRIMARY KEY (`setId`, `questionId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GrammarProgress` (
    `userId` VARCHAR(191) NOT NULL,
    `lessonId` VARCHAR(191) NOT NULL,
    `theory` BOOLEAN NOT NULL DEFAULT false,
    `practice` BOOLEAN NOT NULL DEFAULT false,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`userId`, `lessonId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GrammarReview` (
    `userId` VARCHAR(191) NOT NULL,
    `questionId` VARCHAR(191) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `wrong` INTEGER NOT NULL DEFAULT 0,
    `starred` BOOLEAN NOT NULL DEFAULT false,
    `stage` INTEGER NOT NULL DEFAULT 0,
    `due` DATETIME(3) NULL,
    `lastAnswer` LONGTEXT NULL,

    INDEX `GrammarReview_userId_due_idx`(`userId`, `due`),
    INDEX `GrammarReview_questionId_idx`(`questionId`),
    PRIMARY KEY (`userId`, `questionId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GrammarAttempt` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `setId` VARCHAR(191) NOT NULL,
    `title` LONGTEXT NOT NULL,
    `itemsJson` LONGTEXT NOT NULL,
    `answersJson` LONGTEXT NOT NULL,
    `flagsJson` LONGTEXT NOT NULL,
    `started` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `deadline` DATETIME(3) NOT NULL,
    `submitted` DATETIME(3) NULL,
    `score` DOUBLE NULL,
    `activeUser` VARCHAR(191) NULL,

    UNIQUE INDEX `GrammarAttempt_activeUser_key`(`activeUser`),
    INDEX `GrammarAttempt_userId_started_idx`(`userId`, `started`),
    INDEX `GrammarAttempt_submitted_deadline_idx`(`submitted`, `deadline`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `GrammarLesson` ADD CONSTRAINT `GrammarLesson_topicId_fkey` FOREIGN KEY (`topicId`) REFERENCES `GrammarTopic`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GrammarQuestion` ADD CONSTRAINT `GrammarQuestion_topicId_fkey` FOREIGN KEY (`topicId`) REFERENCES `GrammarTopic`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GrammarQuestion` ADD CONSTRAINT `GrammarQuestion_lessonId_fkey` FOREIGN KEY (`lessonId`) REFERENCES `GrammarLesson`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GrammarQuestion` ADD CONSTRAINT `GrammarQuestion_revisionId_fkey` FOREIGN KEY (`revisionId`) REFERENCES `GrammarRevision`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GrammarSet` ADD CONSTRAINT `GrammarSet_topicId_fkey` FOREIGN KEY (`topicId`) REFERENCES `GrammarTopic`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GrammarSet` ADD CONSTRAINT `GrammarSet_lessonId_fkey` FOREIGN KEY (`lessonId`) REFERENCES `GrammarLesson`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GrammarItem` ADD CONSTRAINT `GrammarItem_setId_fkey` FOREIGN KEY (`setId`) REFERENCES `GrammarSet`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GrammarItem` ADD CONSTRAINT `GrammarItem_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `GrammarQuestion`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GrammarProgress` ADD CONSTRAINT `GrammarProgress_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GrammarProgress` ADD CONSTRAINT `GrammarProgress_lessonId_fkey` FOREIGN KEY (`lessonId`) REFERENCES `GrammarLesson`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GrammarReview` ADD CONSTRAINT `GrammarReview_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GrammarReview` ADD CONSTRAINT `GrammarReview_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `GrammarQuestion`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GrammarAttempt` ADD CONSTRAINT `GrammarAttempt_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GrammarAttempt` ADD CONSTRAINT `GrammarAttempt_setId_fkey` FOREIGN KEY (`setId`) REFERENCES `GrammarSet`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
