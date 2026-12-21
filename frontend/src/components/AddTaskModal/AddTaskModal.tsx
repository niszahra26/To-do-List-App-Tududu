import { useState, type FormEvent } from 'react';
import { taskService } from '../../services/taskService';
import { workingPlanService } from '../../services/workingPlanService';
import { Category, Task, WorkingPlan } from '../../types';
import {
  ACCEPT_ATTACHMENT_ATTR,
  validateAttachmentSelection,
} from '../../utils/attachments';
import { Button } from '../Button/Button';
import { CalendarGrid, type CalendarEntry } from '../CalendarGrid/CalendarGrid';
import { Modal } from '../Modal/Modal';
import styles from './AddTaskModal.module.css';

interface AddTaskModalProps {
  categories: Category[];
  existingPlans: WorkingPlan[];
  onClose: () => void;
  onTaskCreated: (task: Task, createdPlans: WorkingPlan[]) => void;
}

export function AddTaskModal({
  categories,
  existingPlans,
  onClose,
  onTaskCreated,
}: AddTaskModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [deadline, setDeadline] = useState('');
  const [deadlineTime, setDeadlineTime] = useState('');
  const [files, setFiles] = useState<File[]>([]);

  const [startWorkingDay, setStartWorkingDay] = useState('');
  const [endWorkingDay, setEndWorkingDay] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  function handleNext(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) {
      setError('Task name is required.');
      return;
    }
    if (Boolean(deadline) !== Boolean(deadlineTime)) {
      setError('Please provide both deadline date and deadline time.');
      return;
    }
    setError(null);
    setStep(2);
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (endWorkingDay && !startWorkingDay) {
      setError('Please select a Start Working Day before setting an End Working Day.');
      return;
    }
    if (startWorkingDay && endWorkingDay && endWorkingDay < startWorkingDay) {
      setError('End Working Day must be on or after Start Working Day.');
      return;
    }

    setError(null);
    setIsSaving(true);
    try {
      let createdTask = await taskService.create({
        title: title.trim(),
        description: description.trim() || undefined,
        categoryId: categoryId ? Number(categoryId) : null,
        deadline: deadline || undefined,
        deadlineTime: deadline ? deadlineTime : undefined,
      });

      if (files.length > 0) {
        const uploaded = await taskService.uploadAttachments(createdTask.taskId, files);
        createdTask = { ...createdTask, attachments: uploaded };
      }

      const createdPlans: WorkingPlan[] = [];
      if (startWorkingDay) {
        const plan = await workingPlanService.create({
          taskId: createdTask.taskId,
          plannedDate: startWorkingDay,
          endDate: endWorkingDay || undefined,
        });
        createdPlans.push(plan);
        createdTask = {
          ...createdTask,
          workingPlans: [...(createdTask.workingPlans ?? []), plan],
        };
      }

      onTaskCreated(createdTask, createdPlans);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create task');
    } finally {
      setIsSaving(false);
    }
  }

  const calendarEntries: CalendarEntry[] = existingPlans.map((plan) => ({
    id: `existing-plan-${plan.planId}`,
    date: plan.plannedDate.slice(0, 10),
    label: plan.subtask
      ? `${plan.task?.title ?? 'Task'} — ${plan.subtask.title}`
      : (plan.task?.title ?? `Task #${plan.taskId}`),
    isCompleted: plan.task?.isCompleted,
    kind: 'planned',
  }));

  return (
    <Modal
      title={step === 1 ? 'Add Task — Step 1 of 2: Task Info' : 'Add Task — Step 2 of 2: Working Plan'}
      onClose={onClose}
      wide={step === 2}
    >
      {error && (
        <div className={styles.alert} role="alert">
          {error}
        </div>
      )}

      {step === 1 ? (
        <form className={styles.formCol} onSubmit={handleNext}>
          <label className={styles.label} htmlFor="add-task-title">
            Task name
          </label>
          <input
            id="add-task-title"
            className={styles.input}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Submit PBKK report"
            required
          />

          <label className={styles.label} htmlFor="add-task-desc">
            Description (optional)
          </label>
          <textarea
            id="add-task-desc"
            className={styles.textarea}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />

          <div className={styles.row}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="add-task-category">
                Category (optional)
              </label>
              <select
                id="add-task-category"
                className={styles.select}
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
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
              <label className={styles.label} htmlFor="add-task-deadline">
                Due date (optional)
              </label>
              <input
                id="add-task-deadline"
                type="date"
                className={styles.input}
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="add-task-deadline-time">
                Due time {deadline ? '(required)' : '(optional)'}
              </label>
              <input
                id="add-task-deadline-time"
                type="time"
                className={styles.input}
                value={deadlineTime}
                onChange={(e) => setDeadlineTime(e.target.value)}
              />
            </div>
          </div>

          <label className={styles.label} htmlFor="add-task-files">
            Attach file (optional)
          </label>
          <input
            id="add-task-files"
            type="file"
            multiple
            accept={ACCEPT_ATTACHMENT_ATTR}
            onChange={(e) => {
              const selected = e.target.files ? Array.from(e.target.files) : [];
              if (selected.length === 0) {
                setFiles([]);
                return;
              }
              const validationError = validateAttachmentSelection(selected, 0);
              if (validationError) {
                setError(validationError);
                setFiles([]);
                e.target.value = '';
                return;
              }
              setError(null);
              setFiles(selected);
            }}
          />
          <span className={styles.stepHint}>
            Max 3 files, 10 MB each (JPG, JPEG, PNG, WEBP, PDF, DOCX, XLSX, PPTX, TXT).
          </span>

          <div className={styles.row}>
            <Button type="submit">Next</Button>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <form className={styles.formCol} onSubmit={handleSave}>
          <p className={styles.stepHint}>
            Review your existing working plans below, then optionally pick a Start and End Working
            Day (or leave blank to decide later).
          </p>

          <CalendarGrid entries={calendarEntries} ariaLabel="Existing Working Plans Calendar" />

          <div className={styles.row}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="add-task-start-plan">
                Start Working Day (optional)
              </label>
              <input
                id="add-task-start-plan"
                type="date"
                className={styles.input}
                value={startWorkingDay}
                onChange={(e) => setStartWorkingDay(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="add-task-end-plan">
                End Working Day (optional)
              </label>
              <input
                id="add-task-end-plan"
                type="date"
                className={styles.input}
                value={endWorkingDay}
                onChange={(e) => setEndWorkingDay(e.target.value)}
              />
            </div>
          </div>

          <div className={styles.row}>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? 'Saving...' : 'Save'}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setStep(1)}>
              Back
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
