import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '../../components/Button/Button';
import { CalendarGrid, type CalendarEntry } from '../../components/CalendarGrid/CalendarGrid';
import { ShareTaskPanel } from '../../components/ShareTaskPanel/ShareTaskPanel';
import { categoryService } from '../../services/categoryService';
import { taskService } from '../../services/taskService';
import { taskShareService } from '../../services/taskShareService';
import { Category, SharedWithMeItem, Task } from '../../types';
import styles from './TasksPage.module.css';

export function TasksPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [sharedWithMe, setSharedWithMe] = useState<SharedWithMeItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newTitle, setNewTitle] = useState('');
  const [newDeadline, setNewDeadline] = useState('');
  const [newCategoryId, setNewCategoryId] = useState<string>('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [expandedTaskId, setExpandedTaskId] = useState<number | null>(null);
  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<number, string>>({});

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [loadedTasks, loadedCategories, loadedShared] = await Promise.all([
        taskService.list({ category: selectedCategory, search }),
        categoryService.list(),
        taskShareService.listSharedWithMe().catch(() => [] as SharedWithMeItem[]),
      ]);
      setTasks(loadedTasks);
      setCategories(loadedCategories);
      setSharedWithMe(loadedShared);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tasks');
    } finally {
      setIsLoading(false);
    }
  }, [selectedCategory, search]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleCreateTask(event: FormEvent) {
    event.preventDefault();
    if (!newTitle.trim()) return;
    setError(null);
    try {
      const created = await taskService.create({
        title: newTitle.trim(),
        deadline: newDeadline || undefined,
        categoryId: newCategoryId ? Number(newCategoryId) : null,
      });
      setTasks((prev) => [created, ...prev]);
      setNewTitle('');
      setNewDeadline('');
      setNewCategoryId('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create task');
    }
  }

  async function handleCreateCategory(event: FormEvent) {
    event.preventDefault();
    if (!newCategoryName.trim()) return;
    setError(null);
    try {
      const created = await categoryService.create(newCategoryName.trim());
      setCategories((prev) => [...prev, created]);
      setNewCategoryName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create category');
    }
  }

  async function handleDeleteCategory(categoryId: number) {
    setError(null);
    try {
      await categoryService.remove(categoryId);
      if (selectedCategory === String(categoryId)) {
        setSelectedCategory('all');
      }
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete category');
    }
  }

  async function handleToggleComplete(task: Task) {
    setError(null);
    try {
      const updated = await taskService.update(task.taskId, { isCompleted: !task.isCompleted });
      setTasks((prev) => prev.map((t) => (t.taskId === task.taskId ? updated : t)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task');
    }
  }

  async function handleToggleSubmit(task: Task) {
    if (task.isSubmitted) {
      const confirmed = window.confirm('Are you sure you want to mark this task as not submitted?');
      if (!confirmed) return;
    }
    setError(null);
    try {
      const updated = await taskService.update(task.taskId, { isSubmitted: !task.isSubmitted });
      setTasks((prev) => prev.map((t) => (t.taskId === task.taskId ? updated : t)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update submission status');
    }
  }

  async function handleDeleteTask(taskId: number) {
    setError(null);
    try {
      await taskService.remove(taskId);
      setTasks((prev) => prev.filter((t) => t.taskId !== taskId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete task');
    }
  }

  async function handleAddSubtask(taskId: number) {
    const title = subtaskDrafts[taskId]?.trim();
    if (!title) return;
    try {
      const created = await taskService.createSubtask(taskId, title);
      setTasks((prev) =>
        prev.map((t) =>
          t.taskId === taskId ? { ...t, subtasks: [...(t.subtasks ?? []), created] } : t,
        ),
      );
      setSubtaskDrafts((prev) => ({ ...prev, [taskId]: '' }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add subtask');
    }
  }

  async function handleToggleSubtask(taskId: number, subtaskId: number, isCompleted: boolean) {
    try {
      const updated = await taskService.updateSubtask(subtaskId, { isCompleted: !isCompleted });
      setTasks((prev) =>
        prev.map((t) =>
          t.taskId === taskId
            ? {
                ...t,
                subtasks: (t.subtasks ?? []).map((s) =>
                  s.subtaskId === subtaskId ? updated : s,
                ),
              }
            : t,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update subtask');
    }
  }

  async function handleDeleteSubtask(taskId: number, subtaskId: number) {
    try {
      await taskService.deleteSubtask(subtaskId);
      setTasks((prev) =>
        prev.map((t) =>
          t.taskId === taskId
            ? { ...t, subtasks: (t.subtasks ?? []).filter((s) => s.subtaskId !== subtaskId) }
            : t,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete subtask');
    }
  }

  async function handleUploadAttachments(taskId: number, fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    try {
      const uploaded = await taskService.uploadAttachments(taskId, Array.from(fileList));
      setTasks((prev) =>
        prev.map((t) =>
          t.taskId === taskId
            ? { ...t, attachments: [...(t.attachments ?? []), ...uploaded] }
            : t,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload attachment');
    }
  }

  async function handleDeleteAttachment(taskId: number, attachmentId: number) {
    try {
      await taskService.deleteAttachment(attachmentId);
      setTasks((prev) =>
        prev.map((t) =>
          t.taskId === taskId
            ? {
                ...t,
                attachments: (t.attachments ?? []).filter(
                  (a) => a.attachmentId !== attachmentId,
                ),
              }
            : t,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete attachment');
    }
  }

  const deadlineCalendarEntries: CalendarEntry[] = tasks
    .filter((t) => t.deadline)
    .map((t) => ({
      id: `deadline-${t.taskId}`,
      date: t.deadline!.slice(0, 10),
      label: `Due: ${t.title}`,
      isCompleted: t.isCompleted,
      kind: 'deadline',
    }));

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>My Tasks</h1>
          <p className={styles.subtitle}>Central task inventory, deadlines, subtasks, and files.</p>
        </div>
        <div className={styles.actions}>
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

      <form className={styles.card} onSubmit={handleCreateTask}>
        <div className={styles.formRow}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="new-task-title">
              Task title
            </label>
            <input
              id="new-task-title"
              className={styles.input}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g., Submit PBKK report"
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="new-task-category">
              Category (optional)
            </label>
            <select
              id="new-task-category"
              className={styles.select}
              value={newCategoryId}
              onChange={(e) => setNewCategoryId(e.target.value)}
            >
              <option value="">Uncategorized</option>
              {categories.map((cat) => (
                <option key={cat.categoryId} value={cat.categoryId}>
                  {cat.categoryName}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="new-task-deadline">
              Deadline (optional)
            </label>
            <input
              id="new-task-deadline"
              type="date"
              className={styles.input}
              value={newDeadline}
              onChange={(e) => setNewDeadline(e.target.value)}
            />
          </div>
          <Button type="submit">Add Task</Button>
        </div>
      </form>

      <section className={styles.card} aria-label="Filters and categories">
        <div className={styles.formRow}>
          <div className={styles.filters}>
            <button
              type="button"
              className={`${styles.filterBtn} ${selectedCategory === 'all' ? styles.filterBtnActive : ''}`}
              onClick={() => setSelectedCategory('all')}
            >
              All Tasks
            </button>
            <button
              type="button"
              className={`${styles.filterBtn} ${selectedCategory === 'uncategorized' ? styles.filterBtnActive : ''}`}
              onClick={() => setSelectedCategory('uncategorized')}
            >
              Uncategorized
            </button>
            {categories.map((cat) => (
              <span key={cat.categoryId} className={styles.actions}>
                <button
                  type="button"
                  className={`${styles.filterBtn} ${selectedCategory === String(cat.categoryId) ? styles.filterBtnActive : ''}`}
                  onClick={() => setSelectedCategory(String(cat.categoryId))}
                >
                  {cat.categoryName}
                </button>
                <button
                  type="button"
                  aria-label={`Delete category ${cat.categoryName}`}
                  className={styles.filterBtn}
                  onClick={() => void handleDeleteCategory(cat.categoryId)}
                >
                  ×
                </button>
              </span>
            ))}
          </div>

          <input
            aria-label="Search tasks"
            className={styles.input}
            placeholder="Search tasks..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <form className={styles.formRow} onSubmit={handleCreateCategory} style={{ marginTop: '0.75rem' }}>
          <input
            aria-label="New category name"
            className={styles.input}
            placeholder="New category..."
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
          />
          <Button type="submit" variant="secondary">
            Add Category
          </Button>
        </form>
      </section>

      {isLoading ? (
        <p role="status">Loading tasks...</p>
      ) : viewMode === 'calendar' ? (
        <section className={styles.card}>
          <CalendarGrid
            entries={deadlineCalendarEntries}
            ariaLabel="My Tasks Deadline Calendar"
          />
        </section>
      ) : tasks.length === 0 ? (
        <div className={`${styles.card} ${styles.empty}`}>
          {selectedCategory !== 'all' || search.trim() ? (
            <>
              <p>No tasks match the current filters.</p>
              <Button
                variant="secondary"
                onClick={() => {
                  setSelectedCategory('all');
                  setSearch('');
                }}
              >
                Clear filters
              </Button>
            </>
          ) : (
            <p>No tasks yet. Add your first task above.</p>
          )}
        </div>
      ) : (
        <ul className={styles.list}>
          {tasks.map((task) => {
            const subtasks = task.subtasks ?? [];
            const completedSubtasks = subtasks.filter((s) => s.isCompleted).length;
            const isExpanded = expandedTaskId === task.taskId;

            return (
              <li key={task.taskId} className={styles.taskCard}>
                <div className={styles.taskTop}>
                  <div className={styles.taskMain}>
                    <input
                      type="checkbox"
                      aria-label={`Mark ${task.title} as completed`}
                      checked={task.isCompleted}
                      onChange={() => void handleToggleComplete(task)}
                    />
                    <div>
                      <strong className={task.isCompleted ? styles.taskTitleCompleted : undefined}>
                        {task.title}
                      </strong>
                      <div className={styles.meta}>
                        <span className={styles.badge}>
                          {task.category?.categoryName ?? 'Uncategorized'}
                        </span>
                        {task.deadline && <span>Due: {task.deadline.slice(0, 10)}</span>}
                        {subtasks.length > 0 && (
                          <span>
                            {completedSubtasks}/{subtasks.length} subtasks
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className={styles.actions}>
                    <Button
                      variant={task.isSubmitted ? 'primary' : 'secondary'}
                      disabled={!task.isCompleted && !task.isSubmitted}
                      onClick={() => void handleToggleSubmit(task)}
                    >
                      {task.isSubmitted ? 'Submitted' : 'Mark Submitted'}
                    </Button>
                    <Button
                      variant="tertiary"
                      onClick={() => setExpandedTaskId(isExpanded ? null : task.taskId)}
                    >
                      {isExpanded ? 'Hide Details' : 'Details'}
                    </Button>
                    <Button variant="danger" onClick={() => void handleDeleteTask(task.taskId)}>
                      Delete
                    </Button>
                  </div>
                </div>

                {isExpanded && (
                  <div className={styles.details}>
                    <div>
                      <strong>Subtasks</strong>
                      <ul className={styles.subtaskList}>
                        {subtasks.map((sub) => (
                          <li key={sub.subtaskId} className={styles.subtaskItem}>
                            <label>
                              <input
                                type="checkbox"
                                checked={sub.isCompleted}
                                onChange={() =>
                                  void handleToggleSubtask(task.taskId, sub.subtaskId, sub.isCompleted)
                                }
                              />{' '}
                              {sub.title}
                            </label>
                            <Button
                              variant="tertiary"
                              onClick={() => void handleDeleteSubtask(task.taskId, sub.subtaskId)}
                            >
                              Remove
                            </Button>
                          </li>
                        ))}
                      </ul>
                      <div className={styles.formRow} style={{ marginTop: '0.5rem' }}>
                        <input
                          aria-label={`New subtask for ${task.title}`}
                          className={styles.input}
                          placeholder="Add subtask..."
                          value={subtaskDrafts[task.taskId] ?? ''}
                          onChange={(e) =>
                            setSubtaskDrafts((prev) => ({ ...prev, [task.taskId]: e.target.value }))
                          }
                        />
                        <Button
                          variant="secondary"
                          onClick={() => void handleAddSubtask(task.taskId)}
                        >
                          Add Subtask
                        </Button>
                      </div>
                    </div>

                    <div>
                      <strong>Attachments</strong>
                      <ul className={styles.subtaskList}>
                        {(task.attachments ?? []).map((att) => (
                          <li key={att.attachmentId} className={styles.subtaskItem}>
                            <span>{att.fileName}</span>
                            <Button
                              variant="tertiary"
                              onClick={() => void handleDeleteAttachment(task.taskId, att.attachmentId)}
                            >
                              Remove
                            </Button>
                          </li>
                        ))}
                      </ul>
                      <input
                        type="file"
                        multiple
                        aria-label={`Upload attachments for ${task.title}`}
                        onChange={(e) => void handleUploadAttachments(task.taskId, e.target.files)}
                      />
                    </div>

                    <ShareTaskPanel taskId={task.taskId} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {sharedWithMe.length > 0 && (
        <section className={styles.card} aria-label="Shared with me">
          <h2>Shared With Me</h2>
          <ul className={styles.list}>
            {sharedWithMe.map((item) => (
              <li key={item.shareId} className={styles.taskCard}>
                <div className={styles.taskTop}>
                  <div>
                    <strong>{item.task.title}</strong>
                    <div className={styles.meta}>
                      <span className={styles.badge}>{item.permission}</span>
                      {item.task.deadline && <span>Due: {item.task.deadline.slice(0, 10)}</span>}
                    </div>
                  </div>
                  {item.permission === 'EDITOR' && (
                    <Button
                      variant="secondary"
                      onClick={async () => {
                        setError(null);
                        try {
                          const updated = await taskService.update(item.task.taskId, {
                            isCompleted: !item.task.isCompleted,
                          });
                          setSharedWithMe((prev) =>
                            prev.map((s) =>
                              s.shareId === item.shareId ? { ...s, task: updated } : s,
                            ),
                          );
                        } catch (err) {
                          setError(
                            err instanceof Error ? err.message : 'Failed to update shared task',
                          );
                        }
                      }}
                    >
                      {item.task.isCompleted ? 'Reopen' : 'Mark Completed'}
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
