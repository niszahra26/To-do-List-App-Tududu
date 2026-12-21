import { File, FileImage, FileText, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { taskService } from '../../services/taskService';
import { Attachment } from '../../types';
import {
  AttachmentKind,
  formatFileSize,
  getAttachmentKind,
  getFileExtension,
} from '../../utils/attachments';
import { Button } from '../Button/Button';
import { Modal } from '../Modal/Modal';
import styles from './AttachmentList.module.css';

interface AttachmentListProps {
  attachments: Attachment[];
  onDelete: (attachmentId: number) => void | Promise<void>;
  onError?: (message: string) => void;
  deletingId?: number | null;
  readOnly?: boolean;
}

interface ImagePreviewState {
  url: string;
  fileName: string;
  fileSize: number;
}

const ACTION_LABEL: Record<AttachmentKind, string> = {
  image: 'Preview',
  pdf: 'Open PDF',
  download: 'Download',
};

function renderKindIcon(kind: AttachmentKind) {
  if (kind === 'image') {
    return <FileImage size={18} className={styles.iconImage} aria-hidden="true" />;
  }
  if (kind === 'pdf') {
    return <FileText size={18} className={styles.iconPdf} aria-hidden="true" />;
  }
  return <File size={18} className={styles.iconDownload} aria-hidden="true" />;
}

export function AttachmentList({
  attachments,
  onDelete,
  onError,
  deletingId = null,
  readOnly = false,
}: AttachmentListProps) {
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [preview, setPreview] = useState<ImagePreviewState | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  function reportError(message: string) {
    if (onError) {
      onError(message);
    } else {
      setLocalError(message);
    }
  }

  useEffect(() => {
    return () => {
      if (preview) {
        URL.revokeObjectURL(preview.url);
      }
    };
  }, [preview]);

  function closePreview() {
    setPreview(null);
  }

  async function handleOpenAttachment(att: Attachment) {
    const kind = getAttachmentKind(att.fileName);
    const disposition = kind === 'download' ? 'attachment' : 'inline';
    setLoadingId(att.attachmentId);
    setLocalError(null);

    try {
      const blob = await taskService.fetchAttachmentBlob(att.attachmentId, disposition);
      const objectUrl = URL.createObjectURL(blob);

      if (kind === 'image') {
        setPreview({
          url: objectUrl,
          fileName: att.fileName,
          fileSize: att.fileSize,
        });
        return;
      }

      if (kind === 'pdf') {
        const opened = window.open(objectUrl, '_blank', 'noopener,noreferrer');
        if (!opened) {
          URL.revokeObjectURL(objectUrl);
          reportError('Unable to open PDF in a new tab. Please allow pop-ups and try again.');
          return;
        }
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
        return;
      }

      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = att.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Failed to open attachment.');
    } finally {
      setLoadingId(null);
    }
  }

  if (attachments.length === 0) {
    return <p className={styles.empty}>No attachments yet.</p>;
  }

  return (
    <>
      {localError && !onError && (
        <p className={styles.empty} role="alert">
          {localError}
        </p>
      )}
      <ul className={styles.list}>
        {attachments.map((att) => {
          const kind = getAttachmentKind(att.fileName);
          const ext = getFileExtension(att.fileName);
          const isBusy = loadingId === att.attachmentId;
          const isDeleting = deletingId === att.attachmentId;

          return (
            <li key={att.attachmentId} className={styles.card}>
              <button
                type="button"
                className={styles.openBtn}
                onClick={() => void handleOpenAttachment(att)}
                disabled={isBusy || isDeleting}
                aria-label={`${ACTION_LABEL[kind]} ${att.fileName}`}
                title={att.fileName}
              >
                <span className={styles.iconBox}>{renderKindIcon(kind)}</span>
                <span className={styles.meta}>
                  <span className={styles.fileName}>{att.fileName}</span>
                  <span className={styles.subMeta}>
                    <span className={styles.extBadge}>{ext}</span>
                    <span>•</span>
                    <span>{formatFileSize(att.fileSize)}</span>
                    <span>•</span>
                    <span>{isBusy ? 'Loading…' : ACTION_LABEL[kind]}</span>
                  </span>
                </span>
              </button>

              {!readOnly && (
                <button
                  type="button"
                  className={styles.removeBtn}
                  onClick={() => void onDelete(att.attachmentId)}
                  disabled={isDeleting || isBusy}
                  aria-label={`Remove ${att.fileName}`}
                  title={`Remove ${att.fileName}`}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {preview && (
        <Modal title={preview.fileName} onClose={closePreview} wide>
          <div className={styles.previewBody}>
            <img
              src={preview.url}
              alt={preview.fileName}
              className={styles.previewImage}
            />
            <div className={styles.previewFooter}>
              <span>{formatFileSize(preview.fileSize)}</span>
              <Button type="button" variant="secondary" onClick={closePreview}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
