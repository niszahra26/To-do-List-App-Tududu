import { Task } from '../types';

export type TaskStatusLabel = 'On Progress' | 'Completed - Not Submitted' | 'Submitted';

export function getTaskStatusLabel(task: Pick<Task, 'isCompleted' | 'isSubmitted'>): TaskStatusLabel {
  if (!task.isCompleted) return 'On Progress';
  if (!task.isSubmitted) return 'Completed - Not Submitted';
  return 'Submitted';
}

export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTomorrowDateString(): string {
  const now = new Date();
  now.setDate(now.getDate() + 1);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface DeadlineGroup {
  label: 'Overdue' | 'Today' | 'Tomorrow' | 'Upcoming' | 'No Deadline';
  tasks: Task[];
}

export function groupTasksByDeadline(tasks: Task[]): DeadlineGroup[] {
  const today = getTodayDateString();
  const tomorrow = getTomorrowDateString();

  const buckets: Record<DeadlineGroup['label'], Task[]> = {
    Overdue: [],
    Today: [],
    Tomorrow: [],
    Upcoming: [],
    'No Deadline': [],
  };

  for (const task of tasks) {
    if (!task.deadline) {
      buckets['No Deadline'].push(task);
      continue;
    }
    const due = task.deadline.slice(0, 10);
    if (due < today && !task.isCompleted) {
      buckets.Overdue.push(task);
    } else if (due === today) {
      buckets.Today.push(task);
    } else if (due === tomorrow) {
      buckets.Tomorrow.push(task);
    } else if (due < today) {
      // Completed past-due tasks fall under Upcoming/archive order or Today; keep accessible
      buckets.Upcoming.push(task);
    } else {
      buckets.Upcoming.push(task);
    }
  }

  return (Object.keys(buckets) as Array<DeadlineGroup['label']>)
    .map((label) => ({
      label,
      tasks: buckets[label].sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? '')),
    }))
    .filter((group) => group.tasks.length > 0);
}
