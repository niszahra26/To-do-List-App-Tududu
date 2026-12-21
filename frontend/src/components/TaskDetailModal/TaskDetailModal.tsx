import { Share2, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { taskService } from '../../services/taskService';
import { workingPlanService } from '../../services/workingPlanService';
import { Category, Subtask, Task, WorkingPlan } from '../../types';
import {
  ACCEPT_ATTACHMENT_ATTR,
  MAX_ATTACHMENTS_PER_TASK,
  validateAttachmentSelection,
} from '../../utils/attachments';
import { getTaskStatusLabel } from '../../utils/taskStatus';
import { AttachmentList } from '../AttachmentList/AttachmentList';
import { Button } from '../Button/Button';
import { Modal } from '../Modal/Modal';
import { ShareTaskModal } from '../ShareTaskPanel/ShareTaskModal';
import { useToast } from '../Toast/useToast';
import styles from './TaskDetailModal.module.css';

interface TaskDetailModalProps {
  task: Task;
  categories: Category[];
  role?: 'OWNER' | 'EDITOR' | 'VIEWER';
  onClose: () => void;
  onTaskUpdated: (updated: Task) => void;
  onTaskDeleted: (taskId: number) => void;
}

export function TaskDetailModal({
  task,
  categories,
  role,
  onClose,
  onTaskUpdated,
  onTaskDeleted,
}: TaskDetailModalProps) {
  const effectiveRole = role ?? task.currentUserRole ?? 'OWNER';
  const isOwner = effectiveRole === 'OWNER';
  const canEdit = effectiveRole === 'OWNER' || effectiveRole === 'EDITOR';
  const { showSuccess } = useToast();
  const [error, setError] = useState<string | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [deletingAttachmentId, setDeletingAttachmentId] = useState<number | null>(null);

  // Edit Task modal fields
  const [editTitle, setEditTitle] = useState(task.title);
  const [editDescription, setEditDescription] = useState(task.description ?? '');
  const [editCategoryId, setEditCategoryId] = useState(
    task.categoryId !== null ? String(task.categoryId) : '',
  );
  const [editDeadline, setEditDeadline] = useState(task.deadline ? task.deadline.slice(0, 10) : '');
  const [editDeadlineTime, setEditDeadlineTime] = useState(task.deadlineTime ?? '');

  // Add Subtask form
  const [showAddSubtask, setShowAddSubtask] = useState(false);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [newSubtaskPlanDate, setNewSubtaskPlanDate] = useState('');

  // Edit Subtask state (with staged working plan additions/removals)
  const [editingSubtaskId, setEditingSubtaskId] = useState<number | null>(null);
  const [editingSubtaskTitle, setEditingSubtaskTitle] = useState('');
  const [stagedAddDates, setStagedAddDates] = useState<string[]>([]);
  const [stagedRemovePlanIds, setStagedRemovePlanIds] = useState<number[]>([]);
  const [editSubtaskNewDate, setEditSubtaskNewDate] = useState('');

  const statusLabel = getTaskStatusLabel(task);
  const subtasks = task.subtasks ?? [];
  const workingPlans = task.workingPlans ?? [];
  const completedSubtasks = subtasks.filter((s) => s.isCompleted).length;
  const progressPct =
    subtasks.length > 0 ? Math.round((completedSubtasks / subtasks.length) * 100) : 0;

  async function handleStatusTransition(
    payload: { isCompleted?: boolean; isSubmitted?: boolean },
    confirmMessage: string,
  ) {
    if (!window.confirm(confirmMessage)) return;
    setError(null);
    try {
      const updated = await taskService.update(task.taskId, {
        ...payload,
        expectedUpdatedAt: task.updatedAt,
      });
      onTaskUpdated(updated);
      showSuccess('Changes saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task status');
    }
  }

  async function handleSaveEdit(event: FormEvent) {
    event.preventDefault();
    if (!editTitle.trim()) return;
    if (Boolean(editDeadline) !== Boolean(editDeadlineTime)) {
      setError('Please provide both deadline date and deadline time.');
      return;
    }

    setError(null);
    try {
      const updated = await taskService.update(task.taskId, {
        title: editTitle.trim(),
        description: editDescription.trim() || null,
        ...(isOwner ? { categoryId: editCategoryId ? Number(editCategoryId) : null } : {}),
        deadline: editDeadline || null,
        deadlineTime: editDeadline ? editDeadlineTime : null,
        expectedUpdatedAt: task.updatedAt,
      });
      onTaskUpdated(updated);
      setShowEditModal(false);
      showSuccess('Changes saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task');
    }
  }

  async function handleDeleteTask() {
    if (!window.confirm(`Delete "${task.title}" and all its subtasks, files, and working plans?`)) {
      return;
    }
    setError(null);
    try {
      await taskService.remove(task.taskId);
      onTaskDeleted(task.taskId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete task');
    }
  }

  async function handleAddSubtask(event: FormEvent) {
    event.preventDefault();
    const title = newSubtaskTitle.trim();
    if (!title) return;
    setError(null);
    try {
      const created = await taskService.createSubtask(task.taskId, title);
      let nextWorkingPlans = workingPlans;
      if (newSubtaskPlanDate) {
        const createdPlan = await workingPlanService.create({
          taskId: task.taskId,
          subtaskId: created.subtaskId,
          plannedDate: newSubtaskPlanDate,
        });
        nextWorkingPlans = [...nextWorkingPlans, createdPlan];
      }
      onTaskUpdated({
        ...task,
        subtasks: [...subtasks, created],
        workingPlans: nextWorkingPlans,
      });
      setNewSubtaskTitle('');
      setNewSubtaskPlanDate('');
      setShowAddSubtask(false);
      showSuccess('Changes saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add subtask');
    }
  }

  async function handleToggleSubtask(sub: Subtask) {
    setError(null);
    try {
      const updated = await taskService.updateSubtask(sub.subtaskId, {
        isCompleted: !sub.isCompleted,
      });
      onTaskUpdated({
        ...task,
        subtasks: subtasks.map((s) => (s.subtaskId === sub.subtaskId ? updated : s)),
      });
      showSuccess('Changes saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update subtask');
    }
  }

  function startEditSubtask(sub: Subtask) {
    setEditingSubtaskId(sub.subtaskId);
    setEditingSubtaskTitle(sub.title);
    setStagedAddDates([]);
    setStagedRemovePlanIds([]);
    setEditSubtaskNewDate('');
    setError(null);
  }

  function cancelEditSubtask() {
    setEditingSubtaskId(null);
    setEditingSubtaskTitle('');
    setStagedAddDates([]);
    setStagedRemovePlanIds([]);
    setEditSubtaskNewDate('');
  }

  async function handleSaveSubtaskEdit(subtaskId: number) {
    const title = editingSubtaskTitle.trim();
    if (!title) {
      setError('Subtask name cannot be empty.');
      return;
    }
    setError(null);
    try {
      const updated = await taskService.updateSubtask(subtaskId, { title });

      for (const planId of stagedRemovePlanIds) {
        await workingPlanService.remove(planId);
      }

      const addedPlans: WorkingPlan[] = [];
      for (const date of stagedAddDates) {
        const createdPlan = await workingPlanService.create({
          taskId: task.taskId,
          subtaskId,
          plannedDate: date,
        });
        addedPlans.push(createdPlan);
      }

      const nextPlans = [
        ...workingPlans.filter((p) => !stagedRemovePlanIds.includes(p.planId)),
        ...addedPlans,
      ];

      onTaskUpdated({
        ...task,
        subtasks: subtasks.map((s) => (s.subtaskId === subtaskId ? updated : s)),
        workingPlans: nextPlans,
      });
      cancelEditSubtask();
      showSuccess('Changes saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update subtask');
    }
  }

  async function handleDeleteSubtask(subtaskId: number) {
    setError(null);
    try {
      await taskService.deleteSubtask(subtaskId);
      onTaskUpdated({
        ...task,
        subtasks: subtasks.filter((s) => s.subtaskId !== subtaskId),
        workingPlans: workingPlans.filter((p) => p.subtaskId !== subtaskId),
      });
      showSuccess('Changes saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete subtask');
    }
  }

  async function handleUploadFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const existingCount = (task.attachments ?? []).length;
    const validationError = validateAttachmentSelection(files, existingCount);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    try {
      const uploaded = await taskService.uploadAttachments(task.taskId, files);
      onTaskUpdated({
        ...task,
        attachments: [...(task.attachments ?? []), ...uploaded],
      });
      showSuccess('Changes saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload attachments');
    }
  }

  async function handleDeleteAttachment(attachmentId: number) {
    setError(null);
    setDeletingAttachmentId(attachmentId);
    try {
      await taskService.deleteAttachment(attachmentId);
      onTaskUpdated({
        ...task,
        attachments: (task.attachments ?? []).filter((a) => a.attachmentId !== attachmentId),
      });
      showSuccess('Changes saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete attachment');
    } finally {
      setDeletingAttachmentId(null);
    }
  }

  if (showShareModal) {
    return <ShareTaskModal taskId={task.taskId} onClose={() => setShowShareModal(false)} />;
  }

  if (showEditModal) {
    return (
      <Modal title="Edit Task" onClose={() => setShowEditModal(false)}>
        <form className={styles.formCol} onSubmit={handleSaveEdit}>
          {error && (
            <div className={styles.alert} role="alert">
              {error}
            </div>
          )}
          <label className={styles.label} htmlFor="edit-task-title">
            Task name
          </label>
          <input
            id="edit-task-title"
            className={styles.input}
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            required
          />
          <label className={styles.label} htmlFor="edit-task-desc">
            Description (optional)
          </label>
          <textarea
            id="edit-task-desc"
            className={styles.textarea}
            rows={3}
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
          />
          {isOwner && (
            <>
              <label className={styles.label} htmlFor="edit-task-category">
                Category
              </label>
              <select
                id="edit-task-category"
                className={styles.select}
                value={editCategoryId}
                onChange={(e) => setEditCategoryId(e.target.value)}
              >
                <option value="">Uncategorized</option>
                {categories.map((cat) => (
                  <option key={cat.categoryId} value={cat.categoryId}>
                    {cat.categoryName}
                  </option>
                ))}
              </select>
            </>
          )}
          <div className={styles.formRow}>
            <div className={styles.formCol} style={{ flex: 1 }}>
              <label className={styles.label} htmlFor="edit-task-deadline">
                Due date (optional)
              </label>
              <input
                id="edit-task-deadline"
                type="date"
                className={styles.input}
                value={editDeadline}
                onChange={(e) => {
                  const next = e.target.value;
                  setEditDeadline(next);
                  if (!next) setEditDeadlineTime('');
                }}
              />
            </div>
            <div className={styles.formCol} style={{ flex: 1 }}>
              <label className={styles.label} htmlFor="edit-task-deadline-time">
                Due time {editDeadline ? '(required)' : '(optional)'}
              </label>
              <input
                id="edit-task-deadline-time"
                type="time"
                className={styles.input}
                value={editDeadlineTime}
                onChange={(e) => setEditDeadlineTime(e.target.value)}
              />
            </div>
          </div>
          <div className={styles.formRow}>
            <Button type="submit">Save Changes</Button>
            <Button type="button" variant="secondary" onClick={() => setShowEditModal(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </Modal>
    );
  }

  const addSubtaskControl = (
    <div>
      {!showAddSubtask ? (
        <Button variant="secondary" onClick={() => setShowAddSubtask(true)}>
          Add Subtask
        </Button>
      ) : (
        <form className={styles.formRow} onSubmit={handleAddSubtask}>
          <input
            aria-label="Subtask name"
            className={styles.input}
            placeholder="Subtask name"
            value={newSubtaskTitle}
            onChange={(e) => setNewSubtaskTitle(e.target.value)}
          />
          <input
            aria-label="Subtask working day plan (optional)"
            type="date"
            className={styles.input}
            value={newSubtaskPlanDate}
            onChange={(e) => setNewSubtaskPlanDate(e.target.value)}
          />
          <Button type="submit">Save</Button>
          <Button type="button" variant="secondary" onClick={() => setShowAddSubtask(false)}>
            Cancel
          </Button>
        </form>
      )}
    </div>
  );

  return (
    <Modal title={task.title} onClose={onClose} wide>
      {error && (
        <div className={styles.alert} role="alert">
          {error}
        </div>
      )}

      <div className={styles.toolbar}>
        <div className={styles.metaGrid}>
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
            {statusLabel}
          </span>
          {isOwner ? (
            <span className={styles.badge}>
              {task.category?.categoryName ?? 'Uncategorized'}
            </span>
          ) : (
            <span className={styles.badge}>
              Role: {effectiveRole === 'EDITOR' ? 'Editor' : 'Viewer'}
            </span>
          )}
          {task.deadline && (
            <span>
              Due: {task.deadline.slice(0, 10)}
              {task.deadlineTime ? ` ${task.deadlineTime}` : ''}
            </span>
          )}
        </div>

        {canEdit && (
          <div className={styles.iconGroup}>
            <Button variant="secondary" onClick={() => setShowEditModal(true)}>
              Edit Task
            </Button>
            {isOwner && (
              <>
                <button
                  type="button"
                  className={styles.iconBtn}
                  aria-label="Share task"
                  onClick={() => setShowShareModal(true)}
                >
                  <Share2 size={16} />
                </button>
                <button
                  type="button"
                  className={styles.iconBtn}
                  aria-label="Delete task"
                  onClick={() => void handleDeleteTask()}
                >
                  <Trash2 size={16} />
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {task.description && <p className={styles.description}>{task.description}</p>}

      {canEdit && (
        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>Task Status Actions</h3>
        <div className={styles.formRow}>
          {statusLabel === 'On Progress' && (
            <Button
              onClick={() =>
                void handleStatusTransition(
                  { isCompleted: true },
                  'Mark this task as Completed - Not Submitted?',
                )
              }
            >
              Mark as Completed
            </Button>
          )}
          {statusLabel === 'Completed - Not Submitted' && (
            <>
              <Button
                onClick={() =>
                  void handleStatusTransition({ isSubmitted: true }, 'Mark this task as Submitted?')
                }
              >
                Mark as Submitted
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  void handleStatusTransition(
                    { isCompleted: false },
                    'Revert this task back to On Progress?',
                  )
                }
              >
                Revert to On Progress
              </Button>
            </>
          )}
          {statusLabel === 'Submitted' && (
            <Button
              variant="secondary"
              onClick={() =>
                void handleStatusTransition(
                  { isSubmitted: false },
                  'Revert this task to Completed - Not Submitted?',
                )
              }
            >
              Revert to Completed - Not Submitted
            </Button>
          )}
        </div>
      </div>
      )}

      <div className={styles.section}>
        <h3 className={styles.sectionTitle}>Subtasks</h3>

        <div className={styles.progressWrap}>
          <div className={styles.progressBar} aria-hidden="true">
            <div className={styles.progressFill} style={{ width: `${progressPct}%` }} />
          </div>
          <span>
            {completedSubtasks}/{subtasks.length} Subtasks Completed
          </span>
        </div>

        {canEdit && subtasks.length === 0 && addSubtaskControl}

        {subtasks.length > 0 && (
          <>
            <ul className={styles.list}>
              {subtasks.map((sub) => {
                const subPlans = workingPlans.filter(
                  (p) => p.subtaskId === sub.subtaskId && !stagedRemovePlanIds.includes(p.planId),
                );
                const isEditingSub = editingSubtaskId === sub.subtaskId;

                return (
                  <li key={sub.subtaskId} className={styles.listItem}>
                    {isEditingSub ? (
                      <div className={styles.formCol} style={{ width: '100%' }}>
                        <div className={styles.formRow}>
                          <input
                            aria-label="Edit subtask name"
                            className={styles.input}
                            value={editingSubtaskTitle}
                            onChange={(e) => setEditingSubtaskTitle(e.target.value)}
                          />
                        </div>

                        <div className={styles.formRow}>
                          <input
                            aria-label="Assign subtask working plan date"
                            type="date"
                            className={styles.input}
                            value={editSubtaskNewDate}
                            onChange={(e) => setEditSubtaskNewDate(e.target.value)}
                          />
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => {
                              if (
                                editSubtaskNewDate &&
                                !stagedAddDates.includes(editSubtaskNewDate)
                              ) {
                                setStagedAddDates((prev) => [...prev, editSubtaskNewDate]);
                                setEditSubtaskNewDate('');
                              }
                            }}
                          >
                            Add Plan Date
                          </Button>
                        </div>

                        {(subPlans.length > 0 || stagedAddDates.length > 0) && (
                          <div className={styles.metaGrid}>
                            {subPlans.map((p) => (
                              <Button
                                key={p.planId}
                                type="button"
                                variant="tertiary"
                                onClick={() =>
                                  setStagedRemovePlanIds((prev) => [...prev, p.planId])
                                }
                              >
                                {p.plannedDate.slice(0, 10)} ×
                              </Button>
                            ))}
                            {stagedAddDates.map((d) => (
                              <Button
                                key={d}
                                type="button"
                                variant="tertiary"
                                onClick={() =>
                                  setStagedAddDates((prev) => prev.filter((x) => x !== d))
                                }
                              >
                                {d} (new) ×
                              </Button>
                            ))}
                          </div>
                        )}

                        <div className={styles.formRow}>
                          <Button
                            type="button"
                            onClick={() => void handleSaveSubtaskEdit(sub.subtaskId)}
                          >
                            Save
                          </Button>
                          <Button type="button" variant="secondary" onClick={cancelEditSubtask}>
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <label>
                          <input
                            type="checkbox"
                            checked={sub.isCompleted}
                            disabled={!canEdit}
                            onChange={() => void handleToggleSubtask(sub)}
                          />{' '}
                          {sub.title}
                        </label>
                        {canEdit && (
                          <div className={styles.iconGroup}>
                            <Button
                              variant="tertiary"
                              onClick={() => startEditSubtask(sub)}
                            >
                              Edit
                            </Button>
                            <Button
                              variant="tertiary"
                              onClick={() => void handleDeleteSubtask(sub.subtaskId)}
                            >
                              Remove
                            </Button>
                          </div>
                        )}
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
            {canEdit && addSubtaskControl}
          </>
        )}
      </div>

      <div className={styles.section}>
        <h3 className={styles.sectionTitle}>Working Plans</h3>
        {workingPlans.length === 0 ? (
          <span className={styles.metaGrid}>No working dates assigned yet.</span>
        ) : (
          <ul className={styles.list}>
            {workingPlans.map((plan) => (
              <li key={plan.planId} className={styles.listItem}>
                <span>
                  {plan.plannedDate.slice(0, 10)}
                  {plan.subtask ? ` — ${plan.subtask.title}` : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className={styles.section}>
        <h3 className={styles.sectionTitle}>Attached Files</h3>
        <AttachmentList
          attachments={task.attachments ?? []}
          onDelete={handleDeleteAttachment}
          onError={setError}
          deletingId={deletingAttachmentId}
          readOnly={!canEdit}
        />
        {canEdit && (
          <>
            <input
              type="file"
              multiple
              accept={ACCEPT_ATTACHMENT_ATTR}
              aria-label="Attach files"
              disabled={(task.attachments ?? []).length >= MAX_ATTACHMENTS_PER_TASK}
              onChange={(e) => {
                void handleUploadFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <span className={styles.metaText}>
              {(task.attachments ?? []).length}/{MAX_ATTACHMENTS_PER_TASK} attachments · Max 10 MB
              each (JPG, JPEG, PNG, WEBP, PDF, DOCX, XLSX, PPTX, TXT)
            </span>
          </>
        )}
      </div>
    </Modal>
  );
}
