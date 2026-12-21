import { SharedWithMeResponse, TaskShare, TaskSharePermission } from '../types';
import { apiFetch } from './apiClient';

export const taskShareService = {
  listForTask(taskId: number): Promise<TaskShare[]> {
    return apiFetch<TaskShare[]>(`/tasks/${taskId}/shares`);
  },

  inviteByEmail(
    taskId: number,
    email: string,
    permission: TaskSharePermission,
  ): Promise<TaskShare> {
    return apiFetch<TaskShare>(`/tasks/${taskId}/shares/email`, {
      method: 'POST',
      body: JSON.stringify({ email, permission }),
    });
  },

  accept(shareId: number): Promise<void> {
    return apiFetch<void>(`/task-shares/${shareId}/accept`, {
      method: 'POST',
    });
  },

  decline(shareId: number): Promise<void> {
    return apiFetch<void>(`/task-shares/${shareId}/decline`, {
      method: 'POST',
    });
  },

  updateRole(shareId: number, permission: TaskSharePermission): Promise<TaskShare> {
    return apiFetch<TaskShare>(`/task-shares/${shareId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ permission }),
    });
  },

  revoke(shareId: number): Promise<void> {
    return apiFetch<void>(`/task-shares/${shareId}`, {
      method: 'DELETE',
    });
  },

  listSharedWithMe(): Promise<SharedWithMeResponse> {
    return apiFetch<SharedWithMeResponse>('/tasks/shared-with-me');
  },
};
