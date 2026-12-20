import { useEffect, useState } from 'react';
import { taskShareService } from '../../services/taskShareService';
import { TaskShare, TaskSharePermission } from '../../types';
import { Button } from '../Button/Button';
import styles from './ShareTaskPanel.module.css';

export function ShareTaskPanel({ taskId }: { taskId: number }) {
  const [shares, setShares] = useState<TaskShare[]>([]);
  const [email, setEmail] = useState('');
  const [emailPerm, setEmailPerm] = useState<TaskSharePermission>('VIEWER');
  const [linkPerm, setLinkPerm] = useState<TaskSharePermission>('VIEWER');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    taskShareService
      .listForTask(taskId)
      .then(setShares)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load shares'));
  }, [taskId]);

  async function handleInvite() {
    if (!email.trim()) return;
    setError(null);
    try {
      const created = await taskShareService.inviteByEmail(taskId, email.trim(), emailPerm);
      setShares((prev) => [created, ...prev.filter((s) => s.shareId !== created.shareId)]);
      setEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to invite user');
    }
  }

  async function handleCreateLink() {
    setError(null);
    try {
      const created = await taskShareService.createAccessLink(taskId, linkPerm);
      setShares((prev) => [created, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create access link');
    }
  }

  async function handleRegenerate(shareId: number) {
    setError(null);
    try {
      const updated = await taskShareService.regenerateLink(shareId);
      setShares((prev) => prev.map((s) => (s.shareId === shareId ? updated : s)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to regenerate link');
    }
  }

  async function handleExtend(shareId: number) {
    setError(null);
    try {
      const updated = await taskShareService.extendLink(shareId);
      setShares((prev) => prev.map((s) => (s.shareId === shareId ? updated : s)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to extend link');
    }
  }

  async function handleRevoke(shareId: number) {
    setError(null);
    try {
      await taskShareService.revoke(shareId);
      setShares((prev) => prev.filter((s) => s.shareId !== shareId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke share');
    }
  }

  const activeShares = shares.filter((s) => !s.revokedAt);

  return (
    <div className={styles.panel}>
      <strong>Share Task</strong>
      {error && <span className={styles.error}>{error}</span>}

      <div className={styles.row}>
        <input
          aria-label="Invite by email"
          className={styles.input}
          placeholder="Invite email..."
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
        <Button variant="secondary" onClick={() => void handleInvite()}>
          Invite
        </Button>
      </div>

      <div className={styles.row}>
        <select
          aria-label="Link permission"
          className={styles.select}
          value={linkPerm}
          onChange={(e) => setLinkPerm(e.target.value as TaskSharePermission)}
        >
          <option value="VIEWER">Anyone with link (Viewer)</option>
          <option value="EDITOR">Anyone with link (Editor)</option>
        </select>
        <Button variant="secondary" onClick={() => void handleCreateLink()}>
          Generate 30-Day Link
        </Button>
      </div>

      {activeShares.length > 0 && (
        <ul className={styles.list}>
          {activeShares.map((share) => (
            <li key={share.shareId} className={styles.item}>
              <span>
                {share.shareType === 'EMAIL_INVITE'
                  ? `Email: ${share.invitedEmail} (${share.permission}, no expiry)`
                  : `Link: /shared/${share.shareToken} (${share.permission}, expires ${share.expiresAt?.slice(0, 10)})`}
              </span>
              <span className={styles.row}>
                {share.shareType === 'ACCESS_LINK' && (
                  <>
                    <Button variant="tertiary" onClick={() => void handleRegenerate(share.shareId)}>
                      Regenerate
                    </Button>
                    <Button variant="tertiary" onClick={() => void handleExtend(share.shareId)}>
                      Extend +30d
                    </Button>
                  </>
                )}
                <Button variant="danger" onClick={() => void handleRevoke(share.shareId)}>
                  Revoke
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
