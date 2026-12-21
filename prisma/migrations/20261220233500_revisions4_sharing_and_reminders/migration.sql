-- AlterTable: user reminder preferences
ALTER TABLE `user`
  ADD COLUMN `email_reminders_enabled` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `reminder_days_before` INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN `reminder_time` VARCHAR(5) NOT NULL DEFAULT '09:00';

-- AlterTable: email_notification error_message
ALTER TABLE `email_notification`
  ADD COLUMN `error_message` TEXT NULL;

-- Recreate task_share for invitation-based registered-user sharing
DELETE FROM `task_share` WHERE `invited_user_id` IS NULL;

ALTER TABLE `task_share`
  MODIFY COLUMN `invited_user_id` INTEGER NOT NULL,
  ADD COLUMN `status` ENUM('PENDING', 'ACCEPTED', 'DECLINED', 'REVOKED') NOT NULL DEFAULT 'PENDING',
  ADD COLUMN `invited_by_user_id` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `responded_at` DATETIME(0) NULL;

UPDATE `task_share` ts
  JOIN `task` t ON t.`task_id` = ts.`task_id`
  SET ts.`invited_by_user_id` = t.`user_id`,
      ts.`status` = CASE WHEN ts.`revoked_at` IS NOT NULL THEN 'REVOKED' ELSE 'ACCEPTED' END;

CREATE UNIQUE INDEX `uq_task_share_task_user` ON `task_share`(`task_id`, `invited_user_id`);

DROP INDEX `uq_task_share_token` ON `task_share`;
DROP INDEX `uq_task_share_task_email` ON `task_share`;

ALTER TABLE `task_share`
  DROP COLUMN `share_type`,
  DROP COLUMN `invited_email`,
  DROP COLUMN `share_token`,
  DROP COLUMN `expires_at`,
  ALTER COLUMN `invited_by_user_id` DROP DEFAULT;

ALTER TABLE `task_share`
  ADD CONSTRAINT `task_share_invited_by_user_id_fkey`
    FOREIGN KEY (`invited_by_user_id`) REFERENCES `user`(`user_id`)
    ON DELETE CASCADE ON UPDATE CASCADE;
