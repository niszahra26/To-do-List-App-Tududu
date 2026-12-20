import { useEffect, useState, type FormEvent } from 'react';
import { taskShareService } from '../../services/taskShareService';
import { TaskShare, TaskSharePermission } from '../../types';
import { Button } from '../Button/Button';
import { Modal } from '../Modal/Modal';
import styles from './ShareTaskPanel.module.css';

type ShareOption = 'email' | 'link_viewer' | 'link_editor';

interface ShareTaskModalProps {
  taskId: number;
  onClose: () => void;
}

export function ShareTaskModal({ taskId, onClose }: ShareTaskModalProps) {
  const [shares, setShares] = useState<TaskShare[]>([]);
  const [selectedOption, setSelectedOption] = useState<ShareOption>('link_viewer');
  const [email, setEmail] = useState('');
  const [emailPerm, setEmailPerm] = useState<TaskSharePermission>('VIEWER');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    taskShareService
      .listForTask(taskId)
      .then((list) => {
        setShares(list);
        const active = list.find((s) => !s.revokedAt);
        if (active) {
          if (active.shareType === 'EMAIL_INVITE') {
            setSelectedOption('email');
            setEmail(active.invitedEmail ?? '');
            setEmailPerm(active.permission);
          } else {
            setSelectedOption(active.permission === 'EDITOR' ? 'link_editor' : 'link_viewer');
          }
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load shares'));
  }, [taskId]);

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setIsSaving(true);
    try {
      let created: TaskShare;
      if (selectedOption === 'email') {
        if (!email.trim()) {
          setError('Please enter an email address.');
          setIsSaving(false);
          return;
        }
        created = await taskShareService.inviteByEmail(taskId, email.trim(), emailPerm, true);
      } else {
        const perm: TaskSharePermission = selectedOption === 'link_editor' ? 'EDITOR' : 'VIEWER';
        created = await taskShareService.createAccessLink(taskId, perm, true);
      }
      setShares([created]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save sharing settings');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleRegenerate(shareId: number) {
    setError(null);
    try {
      const updated = await taskShareService.regenerateLink(shareId);
      setShares([updated]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to regenerate link');
    }
  }

  async function handleExtend(shareId: number) {
    setError(null);
    try {
      const updated = await taskShareService.extendLink(shareId);
      setShares([updated]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to extend link');
    }
  }

  async function handleRevoke(shareId: number) {
    setError(null);
    try {
      await taskShareService.revoke(shareId);
      setShares([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke share');
    }
  }

  const activeShare = shares.find((s) => !s.revokedAt);

  return (
    <Modal title="Share Task" onClose={onClose}>
      <form className={styles.panel} onSubmit={handleSave}>
        {error && (
          <span className={styles.error} role="alert">
            {error}
          </span>
        )}

        <label className={styles.row}>
          <input
            type="radio"
            name="share-mode"
            checked={selectedOption === 'email'}
            onChange={() => setSelectedOption('email')}
          />
          <span>Invite via Email</span>
        </label>

        {selectedOption === 'email' && (
          <div className={styles.row}>
            <input
              aria-label="Invite email address"
              className={styles.input}
              type="email"
              placeholder="student@its.ac.id"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <select
              aria-label="Email permission"
              className={styles.select}
              value={emailPerm}
              onChange={(e) => setEmailPerm(e.target.value as TaskSharePermission)}
            >
              <option value="VIEWER">Viewer</option>
              <option value="EDITOR">Editor</option>
            </select>
          </div>
        )}

        <label className={styles.row}>
          <input
            type="radio"
            name="share-mode"
            checked={selectedOption === 'link_viewer'}
            onChange={() => setSelectedOption('link_viewer')}
          />
          <span>Anyone with Link (Viewer)</span>
        </label>

        <label className={styles.row}>
          <input
            type="radio"
            name="share-mode"
            checked={selectedOption === 'link_editor'}
            onChange={() => setSelectedOption('link_editor')}
          />
          <span>Anyone with Link (Editor)</span>
        </label>

        <div className={styles.row}>
          <Button type="submit" disabled={isSaving}>
            {isSaving ? 'Saving...' : 'Save'}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </form>

      {activeShare && (
        <div className={styles.item}>
          <span>
            {activeShare.shareType === 'EMAIL_INVITE'
              ? `Active: ${activeShare.invitedEmail} (${activeShare.permission}, no expiry)`
              : `Active Link: /shared/${activeShare.shareToken} (${activeShare.permission}, expires ${activeShare.expiresAt?.slice(0, 10)})`}
          </span>
          <span className={styles.row}>
            {activeShare.shareType === 'ACCESS_LINK' && (
              <>
                <Button variant="tertiary" onClick={() => void handleRegenerate(activeShare.shareId)}>
                  Regenerate
                </Button>
                <Button variant="tertiary" onClick={() => void handleExtend(activeShare.shareId)}>
                  Extend +30d
                </Button>
              </>
            )}
            <Button variant="danger" onClick={() => void handleRevoke(activeShare.shareId)}>
              Revoke
            </Button>
          </span>
        </div>
      )}
    </Modal>
  );
}
