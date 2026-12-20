import { Attachment, Subtask, Task } from '../types';
import { apiFetch, apiFetchBlob } from './apiClient';

export interface CreateTaskPayload {
  title: string;
  description?: string;
  deadline?: string | null;
  deadlineTime?: string | null;
  categoryId?: number | null;
}

export interface UpdateTaskPayload {
  title?: string;
  description?: string | null;
  deadline?: string | null;
  deadlineTime?: string | null;
  categoryId?: number | null;
  isCompleted?: boolean;
  isSubmitted?: boolean;
  expectedUpdatedAt?: string;
}

export const taskService = {
  list(params?: { category?: string; search?: string }): Promise<Task[]> {
    const query = new URLSearchParams();
    if (params?.category && params.category !== 'all') {
      query.set('category', params.category);
    }
    if (params?.search?.trim()) {
      query.set('search', params.search.trim());
    }
    const qs = query.toString();
    return apiFetch<Task[]>(`/tasks${qs ? `?${qs}` : ''}`);
  },

  create(payload: CreateTaskPayload): Promise<Task> {
    return apiFetch<Task>('/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getOne(taskId: number): Promise<Task> {
    return apiFetch<Task>(`/tasks/${taskId}`);
  },

  update(taskId: number, payload: UpdateTaskPayload): Promise<Task> {
    return apiFetch<Task>(`/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  remove(taskId: number): Promise<void> {
    return apiFetch<void>(`/tasks/${taskId}`, {
      method: 'DELETE',
    });
  },

  createSubtask(taskId: number, title: string): Promise<Subtask> {
    return apiFetch<Subtask>(`/tasks/${taskId}/subtasks`, {
      method: 'POST',
      body: JSON.stringify({ title }),
    });
  },

  updateSubtask(
    subtaskId: number,
    payload: { title?: string; isCompleted?: boolean },
  ): Promise<Subtask> {
    return apiFetch<Subtask>(`/subtasks/${subtaskId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteSubtask(subtaskId: number): Promise<void> {
    return apiFetch<void>(`/subtasks/${subtaskId}`, {
      method: 'DELETE',
    });
  },

  uploadAttachments(taskId: number, files: File[]): Promise<Attachment[]> {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));
    return apiFetch<Attachment[]>(`/tasks/${taskId}/attachments`, {
      method: 'POST',
      body: formData,
    });
  },

  deleteAttachment(attachmentId: number): Promise<void> {
    return apiFetch<void>(`/attachments/${attachmentId}`, {
      method: 'DELETE',
    });
  },

  fetchAttachmentBlob(
    attachmentId: number,
    disposition: 'inline' | 'attachment',
  ): Promise<Blob> {
    return apiFetchBlob(`/attachments/${attachmentId}/content?disposition=${disposition}`);
  },
};
