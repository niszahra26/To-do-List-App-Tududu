import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/Button/Button';
import { Modal } from '../../components/Modal/Modal';
import { TaskDetailModal } from '../../components/TaskDetailModal/TaskDetailModal';
import { useToast } from '../../components/Toast/useToast';
import { useAuth } from '../../hooks/useAuth';
import { categoryService } from '../../services/categoryService';
import { taskService } from '../../services/taskService';
import { workingPlanService } from '../../services/workingPlanService';
import { Category, Task, WorkingPlan } from '../../types';
import { getTodayDateString } from '../../utils/taskStatus';
import styles from './DashboardPage.module.css';

function getGreeting(name?: string): string {
  const hour = new Date().getHours();
  const period = hour < 12 ? 'Morning' : hour < 18 ? 'Afternoon' : 'Evening';
  return name ? `${period}, ${name}!` : `${period}!`;
}

export function DashboardPage() {
  const { user } = useAuth();
  const { showSuccess } = useToast();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [todayPlans, setTodayPlans] = useState<WorkingPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newDeadline, setNewDeadline] = useState('');
  const [newDeadlineTime, setNewDeadlineTime] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);

  const today = getTodayDateString();
  const formattedDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [loadedTasks, loadedTodayPlans, loadedCategories] = await Promise.all([
        taskService.list(),
        workingPlanService.list({ from: today, to: today }),
        categoryService.list().catch(() => [] as Category[]),
      ]);
      setTasks(loadedTasks);
      setTodayPlans(loadedTodayPlans);
      setCategories(loadedCategories);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setIsLoading(false);
    }
  }, [today]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  async function handleAddTodo(event: FormEvent) {
    event.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    if (Boolean(newDeadline) !== Boolean(newDeadlineTime)) {
      setModalError('Please provide both deadline date and deadline time.');
      return;
    }
    setModalError(null);
    setError(null);
    try {
      const createdTask = await taskService.create({
        title,
        description: newDescription.trim() || undefined,
        deadline: newDeadline || undefined,
        deadlineTime: newDeadline ? newDeadlineTime : undefined,
      });
      const createdPlan = await workingPlanService.create({
        taskId: createdTask.taskId,
        plannedDate: today,
      });
      setTasks((prev) => [createdTask, ...prev]);
      setTodayPlans((prev) => [...prev, createdPlan]);
      setNewTitle('');
      setNewDescription('');
      setNewDeadline('');
      setNewDeadlineTime('');
      setShowAddModal(false);
      showSuccess('Task added to today');
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to add to-do');
    }
  }

  async function handleToggleComplete(task: Task) {
    setError(null);
    try {
      const updated = await taskService.update(task.taskId, { isCompleted: !task.isCompleted });
      handleTaskUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task');
    }
  }

  function handleTaskUpdated(updated: Task) {
    setTasks((prev) => prev.map((t) => (t.taskId === updated.taskId ? updated : t)));
    setTodayPlans((prev) =>
      prev.map((p) => (p.taskId === updated.taskId ? { ...p, task: updated } : p)),
    );
    if (selectedTask?.taskId === updated.taskId) {
      setSelectedTask(updated);
    }
  }

  function handleTaskDeleted(taskId: number) {
    setTasks((prev) => prev.filter((t) => t.taskId !== taskId));
    setTodayPlans((prev) => prev.filter((p) => p.taskId !== taskId));
    setSelectedTask(null);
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
          <h1 className={styles.title}>{getGreeting(user?.name)}</h1>
          <p className={styles.subtitle}>{formattedDate}</p>
        </div>
        <Button onClick={() => setShowAddModal(true)}>Add To-do List</Button>
      </div>

      {error && (
        <div className={styles.alert} role="alert">
          {error}
        </div>
      )}

      <section className={styles.summaryStrip} aria-label="Task summary">
        <span>
          <strong>{todayPlans.length}</strong> planned today
        </span>
        <span>·</span>
        <span>
          <strong>{completedCount}</strong> of <strong>{tasks.length}</strong> tasks completed
        </span>
      </section>

      {isLoading ? (
        <p role="status">Loading dashboard...</p>
      ) : (
        <div className={styles.columns}>
          <section className={styles.card}>
            <h2 className={styles.sectionTitle}>Planned for Today</h2>
            {todayPlans.length === 0 ? (
              <p className={styles.meta}>
                Nothing planned for today.{' '}
                <Link className={styles.link} to="/working-plan">
                  Plan work
                </Link>
              </p>
            ) : (
              <ul className={styles.list}>
                {todayPlans.map((plan) => {
                  const fullTask =
                    tasks.find((t) => t.taskId === plan.taskId) ?? plan.task ?? undefined;
                  const label = fullTask
                    ? `${fullTask.title}${plan.subtask ? ` — ${plan.subtask.title}` : ''}`
                    : `Task #${plan.taskId}`;

                  return (
                    <li key={plan.planId} className={styles.row}>
                      <div className={styles.rowLeft}>
                        {fullTask && (
                          <input
                            type="checkbox"
                            aria-label={`Mark ${fullTask.title} as completed`}
                            checked={fullTask.isCompleted}
                            onChange={() => void handleToggleComplete(fullTask)}
                          />
                        )}
                        <button
                          type="button"
                          className={`${styles.rowTrigger} ${fullTask?.isCompleted ? styles.completed : ''}`}
                          onClick={() => fullTask && setSelectedTask(fullTask)}
                        >
                          {label}
                        </button>
                      </div>
                    </li>
                  );
                })}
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
                    <div className={styles.rowLeft}>
                      <input
                        type="checkbox"
                        aria-label={`Mark ${task.title} as completed`}
                        checked={task.isCompleted}
                        onChange={() => void handleToggleComplete(task)}
                      />
                      <button
                        type="button"
                        className={styles.rowTrigger}
                        onClick={() => setSelectedTask(task)}
                      >
                        {task.title}
                      </button>
                    </div>
                    <span className={styles.meta}>
                      Due {task.deadline?.slice(0, 10)}
                      {task.deadlineTime ? ` ${task.deadlineTime}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {showAddModal && (
        <Modal title="Add To-do List" onClose={() => setShowAddModal(false)}>
          <form className={styles.modalForm} onSubmit={handleAddTodo}>
            {modalError && (
              <div className={styles.alert} role="alert">
                {modalError}
              </div>
            )}
            <label className={styles.label} htmlFor="dashboard-todo-name">
              Task name
            </label>
            <input
              id="dashboard-todo-name"
              className={styles.input}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="What do you plan to do today?"
              required
            />
            <label className={styles.label} htmlFor="dashboard-todo-desc">
              Description (optional)
            </label>
            <textarea
              id="dashboard-todo-desc"
              className={styles.textarea}
              rows={3}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
            />
            <label className={styles.label} htmlFor="dashboard-todo-due">
              Due date (optional)
            </label>
            <input
              id="dashboard-todo-due"
              type="date"
              className={styles.input}
              value={newDeadline}
              onChange={(e) => setNewDeadline(e.target.value)}
            />
            <label className={styles.label} htmlFor="dashboard-todo-time">
              Due time {newDeadline ? '(required with date)' : '(optional)'}
            </label>
            <input
              id="dashboard-todo-time"
              type="time"
              className={styles.input}
              value={newDeadlineTime}
              onChange={(e) => setNewDeadlineTime(e.target.value)}
            />
            <div className={styles.quickForm}>
              <Button type="submit">Save</Button>
              <Button type="button" variant="secondary" onClick={() => setShowAddModal(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {selectedTask && (
        <TaskDetailModal
          task={selectedTask}
          categories={categories}
          onClose={() => setSelectedTask(null)}
          onTaskUpdated={handleTaskUpdated}
          onTaskDeleted={handleTaskDeleted}
        />
      )}
    </div>
  );
}
