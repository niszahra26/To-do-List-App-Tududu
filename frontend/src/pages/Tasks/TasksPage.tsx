import { CalendarDays, List, MoreVertical } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AddTaskModal } from '../../components/AddTaskModal/AddTaskModal';
import { Button } from '../../components/Button/Button';
import { CalendarGrid, type CalendarEntry } from '../../components/CalendarGrid/CalendarGrid';
import { TaskDetailModal } from '../../components/TaskDetailModal/TaskDetailModal';
import { categoryService } from '../../services/categoryService';
import { taskService } from '../../services/taskService';
import { taskShareService } from '../../services/taskShareService';
import { workingPlanService } from '../../services/workingPlanService';
import { Category, SharedWithMeItem, Task, WorkingPlan } from '../../types';
import { getTaskStatusLabel, groupTasksByDeadline } from '../../utils/taskStatus';
import styles from './TasksPage.module.css';

export function TasksPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [sharedWithMe, setSharedWithMe] = useState<SharedWithMeItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [existingPlans, setExistingPlans] = useState<WorkingPlan[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showAddTaskModal, setShowAddTaskModal] = useState(false);
  const [showManageCategories, setShowManageCategories] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [openMenuTaskId, setOpenMenuTaskId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [loadedTasks, loadedCategories, loadedShared, loadedPlans] = await Promise.all([
        taskService.list({ category: selectedCategory, search }),
        categoryService.list(),
        taskShareService.listSharedWithMe().catch(() => [] as SharedWithMeItem[]),
        workingPlanService.list().catch(() => [] as WorkingPlan[]),
      ]);
      setTasks(loadedTasks);
      setCategories(loadedCategories);
      setSharedWithMe(loadedShared);
      setExistingPlans(loadedPlans);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tasks');
    } finally {
      setIsLoading(false);
    }
  }, [selectedCategory, search]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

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

  async function handleDeleteTask(task: Task) {
    setOpenMenuTaskId(null);
    if (!window.confirm(`Delete "${task.title}"?`)) return;
    setError(null);
    try {
      await taskService.remove(task.taskId);
      setTasks((prev) => prev.filter((t) => t.taskId !== task.taskId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete task');
    }
  }

  function handleTaskUpdated(updated: Task) {
    setTasks((prev) => prev.map((t) => (t.taskId === updated.taskId ? updated : t)));
    if (selectedTask?.taskId === updated.taskId) {
      setSelectedTask(updated);
    }
  }

  function handleTaskDeleted(taskId: number) {
    setTasks((prev) => prev.filter((t) => t.taskId !== taskId));
    setSelectedTask(null);
  }

  const deadlineGroups = groupTasksByDeadline(tasks);
  const deadlineCalendarEntries: CalendarEntry[] = tasks
    .filter((t) => t.deadline)
    .map((t) => ({
      id: `deadline-${t.taskId}`,
      date: t.deadline!.slice(0, 10),
      label: `Due: ${t.title}`,
      taskName: t.title,
      deadlineDate: t.deadline,
      deadlineTime: t.deadlineTime,
      isCompleted: t.isCompleted,
      kind: 'deadline',
    }));

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>My Tasks</h1>
          <p className={styles.subtitle}>Central task inventory, deadlines, and task details.</p>
        </div>

        <div className={styles.headerControls}>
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
          <Button onClick={() => setShowAddTaskModal(true)}>Add Task</Button>
        </div>
      </div>

      {error && (
        <div className={styles.alert} role="alert">
          {error}
        </div>
      )}

      <section className={styles.card} aria-label="Filters and categories">
        <div className={styles.controlsBar}>
          <div className={styles.filters}>
            <button
              type="button"
              aria-pressed={selectedCategory === 'all'}
              className={`${styles.filterBtn} ${selectedCategory === 'all' ? styles.filterBtnActive : ''}`}
              onClick={() => setSelectedCategory('all')}
            >
              All Tasks
            </button>
            <button
              type="button"
              aria-pressed={selectedCategory === 'uncategorized'}
              className={`${styles.filterBtn} ${selectedCategory === 'uncategorized' ? styles.filterBtnActive : ''}`}
              onClick={() => setSelectedCategory('uncategorized')}
            >
              Uncategorized
            </button>
            <button
              type="button"
              aria-pressed={selectedCategory === 'done'}
              className={`${styles.filterBtn} ${selectedCategory === 'done' ? styles.filterBtnActive : ''}`}
              onClick={() => setSelectedCategory('done')}
            >
              Done
            </button>
            {categories.map((cat) => (
              <button
                key={cat.categoryId}
                type="button"
                aria-pressed={selectedCategory === String(cat.categoryId)}
                className={`${styles.filterBtn} ${selectedCategory === String(cat.categoryId) ? styles.filterBtnActive : ''}`}
                onClick={() => setSelectedCategory(String(cat.categoryId))}
              >
                {cat.categoryName}
              </button>
            ))}
          </div>

          <div className={styles.rightControls}>
            <Button
              variant="tertiary"
              aria-expanded={showManageCategories}
              onClick={() => setShowManageCategories((prev) => !prev)}
            >
              {showManageCategories ? 'Done' : 'Add Category'}
            </Button>
            <input
              aria-label="Search tasks"
              className={styles.input}
              placeholder="Search tasks..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {showManageCategories && (
          <div className={styles.manageCategoriesPanel}>
            <form className={styles.formRow} onSubmit={handleCreateCategory}>
              <input
                aria-label="New category name"
                className={styles.input}
                placeholder="New category..."
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
              />
              <Button type="submit" variant="secondary">
                Save Category
              </Button>
            </form>
            {categories.length > 0 && (
              <div className={styles.filters}>
                {categories.map((cat) => (
                  <Button
                    key={cat.categoryId}
                    variant="secondary"
                    aria-label={`Delete category ${cat.categoryName}`}
                    onClick={() => void handleDeleteCategory(cat.categoryId)}
                  >
                    Delete {cat.categoryName}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}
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
            <p>No tasks yet. Click Add Task to create your first task.</p>
          )}
        </div>
      ) : (
        deadlineGroups.map((group) => (
          <section key={group.label} className={styles.groupSection}>
            <h2 className={styles.sectionTitle}>{group.label}</h2>
            <ul className={styles.list}>
              {group.tasks.map((task) => {
                const subtasks = task.subtasks ?? [];
                const completedSubtasks = subtasks.filter((s) => s.isCompleted).length;
                const progressPct =
                  subtasks.length > 0 ? Math.round((completedSubtasks / subtasks.length) * 100) : 0;
                const statusLabel = getTaskStatusLabel(task);
                const isMenuOpen = openMenuTaskId === task.taskId;

                return (
                  <li key={task.taskId} className={styles.taskCard}>
                    <button
                      type="button"
                      className={styles.cardBodyBtn}
                      onClick={() => setSelectedTask(task)}
                    >
                      <div className={styles.cardLeft}>
                        <span className={styles.taskTitle}>{task.title}</span>

                        <div className={styles.progressRow}>
                          <div className={styles.progressBar} aria-hidden="true">
                            <div
                              className={styles.progressFill}
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                          <span>{progressPct}% Completed</span>
                        </div>

                        <span className={styles.subtaskCount}>
                          {completedSubtasks}/{subtasks.length} Subtasks Completed
                        </span>
                      </div>

                      <div className={styles.cardRight}>
                        <span className={styles.dueText}>
                          {task.deadline
                            ? `Due : ${task.deadline.slice(0, 10)}${task.deadlineTime ? ` ${task.deadlineTime}` : ''}`
                            : 'No Deadline'}
                        </span>
                        <span
                          className={[
                            styles.badge,
                            statusLabel === 'Submitted'
                              ? styles.statusSubmitted
                              : statusLabel === 'Completed - Not Submitted'
                                ? styles.statusCompleted
                                : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                        >
                          Status : {statusLabel}
                        </span>
                      </div>
                    </button>

                    <div className={styles.menuWrap}>
                      <button
                        type="button"
                        className={styles.menuBtn}
                        aria-label={`More actions for ${task.title}`}
                        aria-expanded={isMenuOpen}
                        onClick={() => setOpenMenuTaskId(isMenuOpen ? null : task.taskId)}
                      >
                        <MoreVertical size={18} />
                      </button>

                      {isMenuOpen && (
                        <div className={styles.menuPopover} role="menu">
                          <button
                            type="button"
                            role="menuitem"
                            className={styles.menuItem}
                            onClick={() => {
                              setOpenMenuTaskId(null);
                              setSelectedTask(task);
                            }}
                          >
                            Edit Task
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            className={`${styles.menuItem} ${styles.menuItemDanger}`}
                            onClick={() => void handleDeleteTask(task)}
                          >
                            Delete Task
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      {sharedWithMe.length > 0 && (
        <section className={styles.card} aria-label="Shared with me">
          <h2 className={styles.sectionTitle}>Shared With Me</h2>
          <ul className={styles.list}>
            {sharedWithMe.map((item) => (
              <li key={item.shareId} className={styles.taskCard}>
                <div>
                  <strong className={styles.taskTitle}>{item.task.title}</strong>
                  <div className={styles.meta}>
                    <span className={styles.badge}>{item.permission}</span>
                    <span className={styles.badge}>{getTaskStatusLabel(item.task)}</span>
                    {item.task.deadline && (
                      <span>
                        Due: {item.task.deadline.slice(0, 10)}
                        {item.task.deadlineTime ? ` ${item.task.deadlineTime}` : ''}
                      </span>
                    )}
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
              </li>
            ))}
          </ul>
        </section>
      )}

      {showAddTaskModal && (
        <AddTaskModal
          categories={categories}
          existingPlans={existingPlans}
          onClose={() => setShowAddTaskModal(false)}
          onTaskCreated={(createdTask, createdPlans) => {
            setTasks((prev) => [createdTask, ...prev]);
            setExistingPlans((prev) => [...prev, ...createdPlans]);
          }}
        />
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
