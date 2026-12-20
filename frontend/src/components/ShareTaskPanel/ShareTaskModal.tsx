import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { taskShareService } from '../../services/taskShareService';
import { TaskShare, TaskSharePermission } from '../../types';
import { Button } from '../Button/Button';
import { Modal } from '../Modal/Modal';
import { useToast } from '../Toast/useToast';
import styles from './ShareTaskPanel.module.css';

interface ShareTaskModalProps {
  taskId: number;
  onClose: () => void;
}

const STATUS_LABELS: Record<TaskShare['status'], string> = {
  PENDING: 'Pending',
  ACCEPTED: 'Accepted',
  DECLINED: 'Declined',
  REVOKED: 'Revoked',
};

export function ShareTaskModal({ taskId, onClose }: ShareTaskModalProps) {
  const { showSuccess, showError } = useToast();
  const [shares, setShares] = useState<TaskShare[]>([]);
  const [email, setEmail] = useState('');
  const [permission, setPermission] = useState<TaskSharePermission>('VIEWER');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadShares = useCallback(async () => {
    try {
      const list = await taskShareService.listForTask(taskId);
      setShares(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load collaborators.');
    }
  }, [taskId]);

  useEffect(() => {
    void loadShares();
  }, [loadShares]);

  async function handleInvite(event: FormEvent) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setError('Please enter a registered Tududu user email address.');
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      await taskShareService.inviteByEmail(taskId, trimmed, permission);
      setEmail('');
      await loadShares();
      showSuccess('Invitation sent');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send invitation.';
      setError(msg);
      showError(msg);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRoleChange(shareId: number, nextRole: TaskSharePermission) {
    setError(null);
    try {
      const updated = await taskShareService.updateRole(shareId, nextRole);
      setShares((prev) => prev.map((s) => (s.shareId === shareId ? updated : s)));
      showSuccess('Collaborator role updated');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update role.';
      setError(msg);
      showError(msg);
    }
  }

  async function handleRevoke(shareId: number) {
    setError(null);
    try {
      await taskShareService.revoke(shareId);
      setShares((prev) => prev.filter((s) => s.shareId !== shareId));
      showSuccess('Access revoked');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to revoke access.';
      setError(msg);
      showError(msg);
    }
  }

  return (
    <Modal title="Share Task" onClose={onClose}>
      <div className={styles.panel}>
        {error && (
          <div className={styles.error} role="alert">
            {error}
          </div>
        )}

        <form className={styles.row} onSubmit={handleInvite}>
          <input
            aria-label="Collaborator email"
            type="email"
            className={styles.input}
            placeholder="Registered user email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <select
            aria-label="Collaborator role"
            className={styles.select}
            value={permission}
            onChange={(e) => setPermission(e.target.value as TaskSharePermission)}
          >
            <option value="VIEWER">Viewer</option>
            <option value="EDITOR">Editor</option>
          </select>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Sending...' : 'Send Invite'}
          </Button>
        </form>

        {shares.length === 0 ? (
          <p className={styles.error} style={{ color: 'var(--color-text-muted)' }}>
            No collaborators invited yet.
          </p>
        ) : (
          <ul className={styles.list}>
            {shares.map((share) => {
              const canEditRole = share.status === 'PENDING' || share.status === 'ACCEPTED';
              return (
                <li key={share.shareId} className={styles.item}>
                  <div>
                    <strong>{share.invitedUser.name}</strong> ({share.invitedUser.email}) —{' '}
                    <span>{STATUS_LABELS[share.status]}</span>
                  </div>
                  <div className={styles.row}>
                    {canEditRole && (
                      <select
                        aria-label={`Role for ${share.invitedUser.email}`}
                        className={styles.select}
                        value={share.permission}
                        onChange={(e) =>
                          void handleRoleChange(
                            share.shareId,
                            e.target.value as TaskSharePermission,
                          )
                        }
                      >
                        <option value="VIEWER">Viewer</option>
                        <option value="EDITOR">Editor</option>
                      </select>
                    )}
                    <Button
                      variant="tertiary"
                      onClick={() => void handleRevoke(share.shareId)}
                    >
                      Revoke
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}
