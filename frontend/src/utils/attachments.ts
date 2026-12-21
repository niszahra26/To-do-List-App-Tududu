export const MAX_ATTACHMENTS_PER_TASK = 3;
export const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024;

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);
const DOCUMENT_DOWNLOAD_EXTENSIONS = new Set(['docx', 'xlsx', 'pptx', 'txt']);
const ALLOWED_EXTENSIONS = new Set([
  ...IMAGE_EXTENSIONS,
  'pdf',
  ...DOCUMENT_DOWNLOAD_EXTENSIONS,
]);

export const ACCEPT_ATTACHMENT_ATTR =
  '.jpg,.jpeg,.png,.webp,.pdf,.docx,.xlsx,.pptx,.txt';

export type AttachmentKind = 'image' | 'pdf' | 'download';

function extractLowerExtension(fileName: string): string {
  const dotIndex = fileName.lastIndexOf('.');
  if (dotIndex <= 0 || dotIndex === fileName.length - 1) {
    return '';
  }
  return fileName.slice(dotIndex + 1).toLowerCase();
}

export function getFileExtension(fileName: string): string {
  const ext = extractLowerExtension(fileName);
  return ext ? ext.toUpperCase() : 'FILE';
}

export function getAttachmentKind(fileName: string): AttachmentKind {
  const ext = extractLowerExtension(fileName);
  if (IMAGE_EXTENSIONS.has(ext)) return 'image';
  if (ext === 'pdf') return 'pdf';
  return 'download';
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

export function validateAttachmentSelection(
  files: File[],
  existingCount = 0,
): string | null {
  if (existingCount + files.length > MAX_ATTACHMENTS_PER_TASK) {
    return 'A task can have a maximum of 3 attachments.';
  }

  for (const file of files) {
    const ext = extractLowerExtension(file.name);
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return 'Unsupported file format.';
    }
    if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
      return 'File size exceeds the 10 MB limit.';
    }
  }

  return null;
}
