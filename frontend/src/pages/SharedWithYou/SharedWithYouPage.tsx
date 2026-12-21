import { useCallback, useEffect, useState } from 'react';
import { Button } from '../../components/Button/Button';
import { TaskDetailModal } from '../../components/TaskDetailModal/TaskDetailModal';
import { useToast } from '../../components/Toast/useToast';
import { taskService } from '../../services/taskService';
import { taskShareService } from '../../services/taskShareService';
import { PendingShareRequest, SharedWithMeItem, Task } from '../../types';
import { getTaskStatusLabel } from '../../utils/taskStatus';
import styles from './SharedWithYouPage.module.css';

export function SharedWithYouPage() {
  const { showSuccess, showError } = useToast();
  const [accepted, setAccepted] = useState<SharedWithMeItem[]>([]);
  const [pending, setPending] = useState<PendingShareRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyShareId, setBusyShareId] = useState<number | null>(null);
  const [selectedItem, setSelectedItem] = useState<SharedWithMeItem | null>(null);

  const loadData = useCallback(async () => {
    try {
      const data = await taskShareService.listSharedWithMe();
      setAccepted(data.accepted);
      setPending(data.pending);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load shared tasks.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleOpenSharedTask(item: SharedWithMeItem) {
    setError(null);
    try {
      const freshTask = await taskService.getOne(item.task.taskId);
      setSelectedItem({ ...item, task: freshTask });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to open shared task.';
      setError(msg);
      showError(msg);
      await loadData();
    }
  }

  async function handleRespond(shareId: number, accept: boolean) {
    setBusyShareId(shareId);
    setError(null);
    try {
      if (accept) {
        await taskShareService.accept(shareId);
        showSuccess('Invitation accepted');
      } else {
        await taskShareService.decline(shareId);
        showSuccess('Invitation declined');
      }
      await loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to respond to invitation.';
      setError(msg);
      showError(msg);
    } finally {
      setBusyShareId(null);
    }
  }

  function handleTaskUpdated(updated: Task) {
    setAccepted((prev) =>
      prev.map((item) =>
        item.task.taskId === updated.taskId ? { ...item, task: updated } : item,
      ),
    );
    setSelectedItem((prev) =>
      prev && prev.task.taskId === updated.taskId ? { ...prev, task: updated } : prev,
    );
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Shared With You</h1>
        <p className={styles.subtitle}>
          Collaborate on tasks shared with you and review incoming invitations.
        </p>
      </header>

      {error && (
        <div className={styles.alert} role="alert">
          {error}
        </div>
      )}

      {isLoading ? (
        <p className={styles.empty}>Loading shared tasks...</p>
      ) : (
        <div className={styles.columns}>
          <section className={styles.panel} aria-label="Shared Tasks">
            <h2 className={styles.panelTitle}>Shared Tasks</h2>
            {accepted.length === 0 ? (
              <p className={styles.empty}>No shared tasks yet.</p>
            ) : (
              <ul className={styles.list}>
                {accepted.map((item) => {
                  const statusLabel = getTaskStatusLabel(item.task);
                  const roleLabel = item.permission === 'EDITOR' ? 'Editor' : 'Viewer';

                  return (
                    <li key={item.shareId}>
                      <button
                        type="button"
                        className={styles.taskCardBtn}
                        onClick={() => void handleOpenSharedTask(item)}
                      >
                        <div className={styles.cardTop}>
                          <h3 className={styles.taskTitle}>{item.task.title}</h3>
                          <span
                            className={`${styles.badge} ${item.permission === 'EDITOR' ? styles.roleEditor : ''}`}
                          >
                            {roleLabel}
                          </span>
                        </div>
                        <div className={styles.metaRow}>
                          <span>Owner: {item.ownerName}</span>
                          <span>•</span>
                          <span
                            className={`${styles.badge} ${
                              statusLabel !== 'On Progress' ? styles.statusCompleted : ''
                            }`}
                          >
                            {statusLabel}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className={styles.panel} aria-label="Pending Requests">
            <h2 className={styles.panelTitle}>Pending Requests</h2>
            {pending.length === 0 ? (
              <p className={styles.empty}>No pending invitations.</p>
            ) : (
              <ul className={styles.list}>
                {pending.map((req) => (
                  <li key={req.shareId} className={styles.requestCard}>
                    <div>
                      <h3 className={styles.taskTitle}>{req.taskTitle}</h3>
                      <p className={styles.empty}>Shared by {req.senderName}</p>
                    </div>
                    <div className={styles.requestActions}>
                      <Button
                        type="button"
                        disabled={busyShareId === req.shareId}
                        onClick={() => void handleRespond(req.shareId, true)}
                      >
                        Accept
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={busyShareId === req.shareId}
                        onClick={() => void handleRespond(req.shareId, false)}
                      >
                        Decline
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {selectedItem && (
        <TaskDetailModal
          task={selectedItem.task}
          categories={[]}
          role={selectedItem.permission}
          onClose={() => setSelectedItem(null)}
          onTaskUpdated={handleTaskUpdated}
          onTaskDeleted={() => setSelectedItem(null)}
        />
      )}
    </div>
  );
}
