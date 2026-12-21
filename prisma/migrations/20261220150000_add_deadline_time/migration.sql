-- Add optional deadline_time column alongside deadline
ALTER TABLE `task` ADD COLUMN `deadline_time` VARCHAR(5) NULL;

-- Backfill existing tasks that have a deadline date but no deadline_time with 23:59
UPDATE `task`
SET `deadline_time` = '23:59'
WHERE `deadline` IS NOT NULL AND `deadline_time` IS NULL;
