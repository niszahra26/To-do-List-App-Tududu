export interface User {
  userId: number;
  name: string;
  email: string;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  categoryId: number;
  userId: number;
  categoryName: string;
  createdAt: string;
}

export interface Subtask {
  subtaskId: number;
  taskId: number;
  title: string;
  isCompleted: boolean;
  createdAt: string;
}

export interface Attachment {
  attachmentId: number;
  taskId: number;
  fileName: string;
  filePath: string;
  fileSize: number;
  mimeType: string;
  uploadedAt: string;
}

export interface Task {
  taskId: number;
  userId: number;
  categoryId: number | null;
  category?: Category | null;
  title: string;
  description: string | null;
  deadline: string | null;
  deadlineTime: string | null;
  isCompleted: boolean;
  completedAt: string | null;
  isSubmitted: boolean;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
  subtasks?: Subtask[];
  attachments?: Attachment[];
  workingPlans?: WorkingPlan[];
}

export interface WorkingPlan {
  planId: number;
  taskId: number;
  subtaskId: number | null;
  plannedDate: string;
  createdAt: string;
  task?: Task;
  subtask?: Subtask | null;
}

export type TaskShareType = 'EMAIL_INVITE' | 'ACCESS_LINK';
export type TaskSharePermission = 'VIEWER' | 'EDITOR';

export interface TaskShare {
  shareId: number;
  taskId: number;
  shareType: TaskShareType;
  permission: TaskSharePermission;
  invitedEmail: string | null;
  invitedUserId: number | null;
  shareToken: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SharedWithMeItem {
  shareId: number;
  permission: TaskSharePermission;
  task: Task;
}
