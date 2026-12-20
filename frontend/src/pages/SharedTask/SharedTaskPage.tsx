import { useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { Button } from '../../components/Button/Button';
import { taskShareService } from '../../services/taskShareService';
import { Task, TaskSharePermission } from '../../types';
import styles from './SharedTaskPage.module.css';

export function SharedTaskPage() {
  const { token } = useParams<{ token: string }>();
  const [task, setTask] = useState<Task | null>(null);
  const [permission, setPermission] = useState<TaskSharePermission>('VIEWER');
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState('');
  const [completedDraft, setCompletedDraft] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    setIsLoading(true);
    setError(null);
    taskShareService
      .getByToken(token)
      .then((res) => {
        setTask(res.task);
        setPermission(res.permission);
        setExpiresAt(res.expiresAt);
        setTitleDraft(res.task.title);
        setCompletedDraft(res.task.isCompleted);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to access shared task');
      })
      .finally(() => setIsLoading(false));
  }, [token]);

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!token || !titleDraft.trim()) return;
    setError(null);
    setSavedMsg(null);
    try {
      const updated = await taskShareService.updateByToken(token, {
        title: titleDraft.trim(),
        isCompleted: completedDraft,
      });
      setTask(updated);
      setSavedMsg('Changes saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save changes');
    }
  }

  return (
    <main className={styles.container}>
      <section className={styles.card}>
        {isLoading ? (
          <p role="status">Loading shared task...</p>
        ) : error && !task ? (
          <div className={styles.alert} role="alert">
            {error}
          </div>
        ) : task ? (
          <>
            <div className={styles.header}>
              <span className={styles.badge}>Shared Task ({permission})</span>
              {expiresAt && (
                <span className={styles.meta}>Link expires: {expiresAt.slice(0, 10)}</span>
              )}
            </div>

            {error && (
              <div className={styles.alert} role="alert">
                {error}
              </div>
            )}

            {permission === 'EDITOR' ? (
              <form className={styles.form} onSubmit={handleSave}>
                <label className={styles.label} htmlFor="shared-task-title">
                  Task title
                </label>
                <input
                  id="shared-task-title"
                  className={styles.input}
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                />
                <label>
                  <input
                    type="checkbox"
                    checked={completedDraft}
                    onChange={(e) => setCompletedDraft(e.target.checked)}
                  />{' '}
                  Completed
                </label>
                {savedMsg && <p className={styles.meta}>{savedMsg}</p>}
                <Button type="submit">Save Changes</Button>
              </form>
            ) : (
              <>
                <h1 className={styles.title}>{task.title}</h1>
                {task.description && <p>{task.description}</p>}
                <p className={styles.meta}>
                  Status: {task.isCompleted ? 'Completed' : 'In Progress'}
                  {task.deadline ? ` • Due ${task.deadline.slice(0, 10)}` : ''}
                </p>
              </>
            )}
          </>
        ) : null}
      </section>
    </main>
  );
}
