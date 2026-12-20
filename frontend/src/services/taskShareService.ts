import { SharedWithMeItem, Task, TaskShare, TaskSharePermission } from '../types';
import { apiFetch } from './apiClient';
import { UpdateTaskPayload } from './taskService';

export const taskShareService = {
  listForTask(taskId: number): Promise<TaskShare[]> {
    return apiFetch<TaskShare[]>(`/tasks/${taskId}/shares`);
  },

  inviteByEmail(
    taskId: number,
    email: string,
    permission: TaskSharePermission,
    exclusive = false,
  ): Promise<TaskShare> {
    return apiFetch<TaskShare>(`/tasks/${taskId}/shares/email`, {
      method: 'POST',
      body: JSON.stringify({ email, permission, exclusive }),
    });
  },

  createAccessLink(
    taskId: number,
    permission: TaskSharePermission,
    exclusive = false,
  ): Promise<TaskShare> {
    return apiFetch<TaskShare>(`/tasks/${taskId}/shares/link`, {
      method: 'POST',
      body: JSON.stringify({ permission, exclusive }),
    });
  },

  regenerateLink(shareId: number): Promise<TaskShare> {
    return apiFetch<TaskShare>(`/task-shares/${shareId}/regenerate`, {
      method: 'POST',
    });
  },

  extendLink(shareId: number): Promise<TaskShare> {
    return apiFetch<TaskShare>(`/task-shares/${shareId}/extend`, {
      method: 'POST',
    });
  },

  revoke(shareId: number): Promise<void> {
    return apiFetch<void>(`/task-shares/${shareId}`, {
      method: 'DELETE',
    });
  },

  listSharedWithMe(): Promise<SharedWithMeItem[]> {
    return apiFetch<SharedWithMeItem[]>('/tasks/shared-with-me');
  },

  getByToken(
    token: string,
  ): Promise<{ permission: TaskSharePermission; expiresAt: string | null; task: Task }> {
    return apiFetch(`/task-shares/link/${encodeURIComponent(token)}`);
  },

  updateByToken(token: string, payload: UpdateTaskPayload): Promise<Task> {
    return apiFetch<Task>(`/task-shares/link/${encodeURIComponent(token)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
};
