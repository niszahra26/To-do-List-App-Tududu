import { WorkingPlan } from '../types';
import { apiFetch } from './apiClient';

export const workingPlanService = {
  list(params?: { from?: string; to?: string }): Promise<WorkingPlan[]> {
    const query = new URLSearchParams();
    if (params?.from) query.set('from', params.from);
    if (params?.to) query.set('to', params.to);
    const qs = query.toString();
    return apiFetch<WorkingPlan[]>(`/working-plans${qs ? `?${qs}` : ''}`);
  },

  create(payload: {
    taskId: number;
    subtaskId?: number | null;
    plannedDate: string;
    endDate?: string;
  }): Promise<WorkingPlan> {
    return apiFetch<WorkingPlan>('/working-plans', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  update(planId: number, plannedDate: string): Promise<WorkingPlan> {
    return apiFetch<WorkingPlan>(`/working-plans/${planId}`, {
      method: 'PATCH',
      body: JSON.stringify({ plannedDate }),
    });
  },

  remove(planId: number): Promise<void> {
    return apiFetch<void>(`/working-plans/${planId}`, {
      method: 'DELETE',
    });
  },
};
