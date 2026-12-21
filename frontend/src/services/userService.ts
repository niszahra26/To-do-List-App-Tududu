import { User } from '../types';
import { apiFetch } from './apiClient';

export const userService = {
  async getMe(): Promise<User> {
    const res = await apiFetch<{ user: User }>('/users/me');
    return res.user;
  },

  async updateMe(payload: { name: string; email: string }): Promise<User> {
    const res = await apiFetch<{ user: User }>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.user;
  },

  async updateNotificationPreferences(payload: {
    emailRemindersEnabled: boolean;
    reminderDaysBefore?: number;
    reminderTime?: string;
  }): Promise<User> {
    const res = await apiFetch<{ user: User }>('/users/me/notification-preferences', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.user;
  },
};
