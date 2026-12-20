import { CalendarDays, CalendarX2, List } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '../../components/Button/Button';
import { CalendarGrid, type CalendarEntry } from '../../components/CalendarGrid/CalendarGrid';
import { taskService } from '../../services/taskService';
import { workingPlanService } from '../../services/workingPlanService';
import { Task, WorkingPlan } from '../../types';
import styles from './WorkingPlanPage.module.css';

function formatDayHeading(dateStr: string): string {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function WorkingPlanPage() {
  const [plans, setPlans] = useState<WorkingPlan[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [selectedSubtaskId, setSelectedSubtaskId] = useState<string>('');
  const [plannedDate, setPlannedDate] = useState<string>('');
  const [expandedUnscheduledId, setExpandedUnscheduledId] = useState<number | null>(null);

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
  const unscheduledTasks = tasks.filter((t) => !scheduledTaskIds.has(t.taskId));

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

  // Group plans by YYYY-MM-DD
  const plansByDay = new Map<string, WorkingPlan[]>();
  for (const plan of [...plans].sort((a, b) => a.plannedDate.localeCompare(b.plannedDate))) {
    const key = plan.plannedDate.slice(0, 10);
    const list = plansByDay.get(key) ?? [];
    list.push(plan);
    plansByDay.set(key, list);
  }

  const calendarEntries: CalendarEntry[] = plans.map((plan) => {
    const fullTask = tasks.find((t) => t.taskId === plan.taskId) ?? plan.task;
    return {
      id: `plan-${plan.planId}`,
      date: plan.plannedDate.slice(0, 10),
      label: plan.subtask
        ? `${fullTask?.title ?? 'Task'} — ${plan.subtask.title}`
        : (fullTask?.title ?? `Task #${plan.taskId}`),
      taskName: fullTask?.title,
      deadlineDate: fullTask?.deadline,
      deadlineTime: fullTask?.deadlineTime,
      isCompleted: fullTask?.isCompleted,
      kind: 'planned',
    };
  });

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Working Plan</h1>
          <p className={styles.subtitle}>
            Schedule when you intend to work on tasks (separate from deadlines).
          </p>
        </div>
        <div className={styles.viewToggle} role="group" aria-label="View mode">
          <button
            type="button"
            aria-label="List View"
            aria-pressed={viewMode === 'list'}
            className={`${styles.iconToggleBtn} ${viewMode === 'list' ? styles.iconToggleBtnActive : ''}`}
            onClick={() => setViewMode('list')}
          >
            <List size={18} />
          </button>
          <button
            type="button"
            aria-label="Calendar View"
            aria-pressed={viewMode === 'calendar'}
            className={`${styles.iconToggleBtn} ${viewMode === 'calendar' ? styles.iconToggleBtnActive : ''}`}
            onClick={() => setViewMode('calendar')}
          >
            <CalendarDays size={18} />
          </button>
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
            Array.from(plansByDay.entries()).map(([dateKey, dayPlans]) => (
              <div key={dateKey} className={styles.dayGroup}>
                <h3 className={styles.dayHeading}>{formatDayHeading(dateKey)}</h3>
                <ul className={styles.list}>
                  {dayPlans.map((plan) => (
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
                          {plan.task?.deadline && (
                            <div className={styles.meta}>
                              <span>
                                Due: {plan.task.deadline.slice(0, 10)}
                                {plan.task.deadlineTime ? ` ${plan.task.deadlineTime}` : ''}
                              </span>
                            </div>
                          )}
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
                        <button
                          type="button"
                          className={styles.iconBtn}
                          aria-label={`Remove working day for ${plan.task?.title ?? 'task'}`}
                          title="Remove assigned working day (does not delete task)"
                          onClick={() => void handleRemovePlan(plan.planId)}
                        >
                          <CalendarX2 size={18} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </section>
      )}

      <section className={styles.card}>
        <h2 className={styles.sectionTitle}>Unscheduled Tasks</h2>
        {unscheduledTasks.length === 0 ? (
          <p>All tasks have at least one planned working date.</p>
        ) : (
          <ul className={styles.list}>
            {unscheduledTasks.map((task) => {
              const isExpanded = expandedUnscheduledId === task.taskId;
              return (
                <li key={task.taskId} className={styles.planRow} style={{ display: 'block' }}>
                  <button
                    type="button"
                    className={styles.unscheduledBtn}
                    aria-expanded={isExpanded}
                    onClick={() => setExpandedUnscheduledId(isExpanded ? null : task.taskId)}
                  >
                    <span>{task.title}</span>
                    <span className={styles.meta}>{isExpanded ? 'Hide' : 'Details'}</span>
                  </button>
                  {isExpanded && (
                    <div className={styles.unscheduledDetails}>
                      {task.description && <span>{task.description}</span>}
                      <span>
                        Deadline:{' '}
                        {task.deadline
                          ? `${task.deadline.slice(0, 10)}${task.deadlineTime ? ` ${task.deadlineTime}` : ''}`
                          : 'No Deadline'}
                      </span>
                      {(task.subtasks?.length ?? 0) > 0 && (
                        <span>Subtasks: {task.subtasks!.map((s) => s.title).join(', ')}</span>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
