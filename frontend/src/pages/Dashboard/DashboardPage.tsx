import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/Button/Button';
import { taskService } from '../../services/taskService';
import { workingPlanService } from '../../services/workingPlanService';
import { Task, WorkingPlan } from '../../types';
import styles from './DashboardPage.module.css';

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function DashboardPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [todayPlans, setTodayPlans] = useState<WorkingPlan[]>([]);
  const [quickTitle, setQuickTitle] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const today = getTodayDateString();

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [loadedTasks, loadedTodayPlans] = await Promise.all([
        taskService.list(),
        workingPlanService.list({ from: today, to: today }),
      ]);
      setTasks(loadedTasks);
      setTodayPlans(loadedTodayPlans);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setIsLoading(false);
    }
  }, [today]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  async function handleQuickAdd(event: FormEvent) {
    event.preventDefault();
    const title = quickTitle.trim();
    if (!title) return;
    setError(null);
    try {
      const created = await taskService.create({ title });
      setTasks((prev) => [created, ...prev]);
      setQuickTitle('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create task');
    }
  }

  async function handleToggleComplete(task: Task) {
    setError(null);
    try {
      const updated = await taskService.update(task.taskId, { isCompleted: !task.isCompleted });
      setTasks((prev) => prev.map((t) => (t.taskId === task.taskId ? updated : t)));
      setTodayPlans((prev) =>
        prev.map((p) => (p.taskId === task.taskId ? { ...p, task: updated } : p)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task');
    }
  }

  const completedCount = tasks.filter((t) => t.isCompleted).length;
  const upcomingDeadlines = tasks
    .filter((t) => !t.isCompleted && t.deadline)
    .sort((a, b) => (a.deadline! < b.deadline! ? -1 : 1))
    .slice(0, 5);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Dashboard</h1>
          <p className={styles.subtitle}>Focus for {today} — Do What To-Do.</p>
        </div>
        <Link className={styles.link} to="/tasks">
          Go to My Tasks →
        </Link>
      </div>

      {error && (
        <div className={styles.alert} role="alert">
          {error}
        </div>
      )}

      <section className={styles.summaryGrid} aria-label="Task summary">
        <div className={styles.statCard}>
          <span className={styles.statValue}>{tasks.length}</span>
          <span className={styles.statLabel}>Total Tasks</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statValue}>{completedCount}</span>
          <span className={styles.statLabel}>Completed</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statValue}>{todayPlans.length}</span>
          <span className={styles.statLabel}>Planned Today</span>
        </div>
      </section>

      <form className={`${styles.card} ${styles.quickForm}`} onSubmit={handleQuickAdd}>
        <input
          aria-label="Quick add task"
          className={styles.input}
          placeholder="Quick add a task..."
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
        />
        <Button type="submit">Add Task</Button>
      </form>

      {isLoading ? (
        <p role="status">Loading dashboard...</p>
      ) : (
        <div className={styles.columns}>
          <section className={styles.card}>
            <h2 className={styles.sectionTitle}>Planned for Today</h2>
            {todayPlans.length === 0 ? (
              <p className={styles.meta}>
                Nothing planned for today. <Link className={styles.link} to="/working-plan">Plan work</Link>
              </p>
            ) : (
              <ul className={styles.list}>
                {todayPlans.map((plan) => (
                  <li key={plan.planId} className={styles.row}>
                    <div className={styles.rowLeft}>
                      {plan.task && (
                        <input
                          type="checkbox"
                          aria-label={`Mark ${plan.task.title} as completed`}
                          checked={plan.task.isCompleted}
                          onChange={() => void handleToggleComplete(plan.task!)}
                        />
                      )}
                      <span className={plan.task?.isCompleted ? styles.completed : undefined}>
                        {plan.task?.title ?? `Task #${plan.taskId}`}
                        {plan.subtask ? ` — ${plan.subtask.title}` : ''}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={styles.card}>
            <h2 className={styles.sectionTitle}>Upcoming Deadlines</h2>
            {upcomingDeadlines.length === 0 ? (
              <p className={styles.meta}>No upcoming deadlines.</p>
            ) : (
              <ul className={styles.list}>
                {upcomingDeadlines.map((task) => (
                  <li key={task.taskId} className={styles.row}>
                    <span>{task.title}</span>
                    <span className={styles.meta}>Due {task.deadline?.slice(0, 10)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
