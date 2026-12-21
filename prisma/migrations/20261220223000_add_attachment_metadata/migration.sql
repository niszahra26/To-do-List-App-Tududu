-- Add file_size and mime_type metadata to existing attachment table
ALTER TABLE `attachment`
  ADD COLUMN `file_size` INT NOT NULL DEFAULT 0,
  ADD COLUMN `mime_type` VARCHAR(120) NOT NULL DEFAULT 'application/octet-stream';
