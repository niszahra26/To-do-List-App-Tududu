import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '../../components/Button/Button';
import { CalendarGrid, type CalendarEntry } from '../../components/CalendarGrid/CalendarGrid';
import { taskService } from '../../services/taskService';
import { workingPlanService } from '../../services/workingPlanService';
import { Task, WorkingPlan } from '../../types';
import styles from './WorkingPlanPage.module.css';

export function WorkingPlanPage() {
  const [plans, setPlans] = useState<WorkingPlan[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [selectedSubtaskId, setSelectedSubtaskId] = useState<string>('');
  const [plannedDate, setPlannedDate] = useState<string>('');

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [loadedPlans, loadedTasks] = await Promise.all([
        workingPlanService.list(),
        taskService.list(),
      ]);
      setPlans(loadedPlans);
      setTasks(loadedTasks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load working plans');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedTask = tasks.find((t) => String(t.taskId) === selectedTaskId);
  const scheduledTaskIds = new Set(plans.map((p) => p.taskId));
  const decideLaterTasks = tasks.filter((t) => !scheduledTaskIds.has(t.taskId));

  async function handleCreatePlan(event: FormEvent) {
    event.preventDefault();
    if (!selectedTaskId || !plannedDate) return;
    setError(null);
    try {
      const created = await workingPlanService.create({
        taskId: Number(selectedTaskId),
        subtaskId: selectedSubtaskId ? Number(selectedSubtaskId) : null,
        plannedDate,
      });
      setPlans((prev) => [...prev, created]);
      setSelectedSubtaskId('');
      setPlannedDate('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add working plan');
    }
  }

  async function handleReschedule(planId: number, nextDate: string) {
    if (!nextDate) return;
    setError(null);
    try {
      const updated = await workingPlanService.update(planId, nextDate);
      setPlans((prev) => prev.map((p) => (p.planId === planId ? updated : p)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reschedule working plan');
    }
  }

  async function handleRemovePlan(planId: number) {
    setError(null);
    try {
      await workingPlanService.remove(planId);
      setPlans((prev) => prev.filter((p) => p.planId !== planId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove working plan');
    }
  }

  async function handleToggleTaskComplete(task: Task) {
    setError(null);
    try {
      const updated = await taskService.update(task.taskId, { isCompleted: !task.isCompleted });
      setTasks((prev) => prev.map((t) => (t.taskId === task.taskId ? updated : t)));
      setPlans((prev) =>
        prev.map((p) => (p.taskId === task.taskId ? { ...p, task: updated } : p)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task');
    }
  }

  const calendarEntries: CalendarEntry[] = plans.map((plan) => ({
    id: `plan-${plan.planId}`,
    date: plan.plannedDate.slice(0, 10),
    label: plan.subtask
      ? `${plan.task?.title ?? 'Task'} — ${plan.subtask.title}`
      : (plan.task?.title ?? `Task #${plan.taskId}`),
    isCompleted: plan.task?.isCompleted,
    kind: 'planned',
  }));

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Working Plan</h1>
          <p className={styles.subtitle}>
            Schedule when you intend to work on tasks (separate from deadlines).
          </p>
        </div>
        <div className={styles.viewToggle}>
          <Button
            variant={viewMode === 'list' ? 'primary' : 'secondary'}
            onClick={() => setViewMode('list')}
          >
            List View
          </Button>
          <Button
            variant={viewMode === 'calendar' ? 'primary' : 'secondary'}
            onClick={() => setViewMode('calendar')}
          >
            Calendar View
          </Button>
        </div>
      </div>

      {error && (
        <div className={styles.alert} role="alert">
          {error}
        </div>
      )}

      <form className={styles.card} onSubmit={handleCreatePlan}>
        <div className={styles.formRow}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="plan-task">
              Task
            </label>
            <select
              id="plan-task"
              className={styles.select}
              value={selectedTaskId}
              onChange={(e) => {
                setSelectedTaskId(e.target.value);
                setSelectedSubtaskId('');
              }}
            >
              <option value="">Select a task...</option>
              {tasks.map((task) => (
                <option key={task.taskId} value={task.taskId}>
                  {task.title}
                </option>
              ))}
            </select>
          </div>

          {selectedTask && (selectedTask.subtasks?.length ?? 0) > 0 && (
            <div className={styles.field}>
              <label className={styles.label} htmlFor="plan-subtask">
                Subtask (optional)
              </label>
              <select
                id="plan-subtask"
                className={styles.select}
                value={selectedSubtaskId}
                onChange={(e) => setSelectedSubtaskId(e.target.value)}
              >
                <option value="">Whole task</option>
                {selectedTask.subtasks?.map((sub) => (
                  <option key={sub.subtaskId} value={sub.subtaskId}>
                    {sub.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className={styles.field}>
            <label className={styles.label} htmlFor="plan-date">
              Planned working date
            </label>
            <input
              id="plan-date"
              type="date"
              className={styles.input}
              value={plannedDate}
              onChange={(e) => setPlannedDate(e.target.value)}
            />
          </div>

          <Button type="submit">Add to Plan</Button>
        </div>
      </form>

      {isLoading ? (
        <p role="status">Loading working plan...</p>
      ) : viewMode === 'calendar' ? (
        <section className={styles.card}>
          <CalendarGrid entries={calendarEntries} ariaLabel="Working Plan Calendar" />
        </section>
      ) : (
        <section className={styles.card}>
          <h2 className={styles.sectionTitle}>Planned Work</h2>
          {plans.length === 0 ? (
            <p>No planned working dates yet.</p>
          ) : (
            <ul className={styles.list}>
              {plans.map((plan) => (
                <li key={plan.planId} className={styles.planRow}>
                  <div className={styles.planInfo}>
                    {plan.task && (
                      <input
                        type="checkbox"
                        aria-label={`Mark ${plan.task.title} as completed`}
                        checked={plan.task.isCompleted}
                        onChange={() => void handleToggleTaskComplete(plan.task!)}
                      />
                    )}
                    <div>
                      <strong className={plan.task?.isCompleted ? styles.completed : undefined}>
                        {plan.task?.title ?? `Task #${plan.taskId}`}
                      </strong>
                      {plan.subtask && <div>Subtask: {plan.subtask.title}</div>}
                      <div className={styles.meta}>
                        <span>Planned: {plan.plannedDate.slice(0, 10)}</span>
                        {plan.task?.deadline && (
                          <span>Due: {plan.task.deadline.slice(0, 10)}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className={styles.actions}>
                    <input
                      type="date"
                      aria-label={`Reschedule ${plan.task?.title ?? 'plan'}`}
                      className={styles.input}
                      value={plan.plannedDate.slice(0, 10)}
                      onChange={(e) => void handleReschedule(plan.planId, e.target.value)}
                    />
                    <Button variant="danger" onClick={() => void handleRemovePlan(plan.planId)}>
                      Remove
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className={styles.card}>
        <h2 className={styles.sectionTitle}>Decide Later (Unscheduled Tasks)</h2>
        {decideLaterTasks.length === 0 ? (
          <p>All tasks have at least one planned working date.</p>
        ) : (
          <ul className={styles.list}>
            {decideLaterTasks.map((task) => (
              <li key={task.taskId} className={styles.planRow}>
                <span>{task.title}</span>
                {task.deadline && (
                  <span className={styles.meta}>Due: {task.deadline.slice(0, 10)}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
