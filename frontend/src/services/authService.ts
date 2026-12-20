import { User } from '../types';
import { apiFetch, setAccessToken } from './apiClient';

interface AuthResponse {
  accessToken: string;
  user: User;
}

export const authService = {
  async register(name: string, email: string, password: string): Promise<User> {
    const res = await apiFetch<{ user: User }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
    return res.user;
  },

  async login(email: string, password: string): Promise<User> {
    const res = await apiFetch<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setAccessToken(res.accessToken);
    return res.user;
  },

  async refresh(): Promise<User | null> {
    try {
      const res = await apiFetch<AuthResponse>('/auth/refresh', {
        method: 'POST',
      });
      setAccessToken(res.accessToken);
      return res.user;
    } catch {
      setAccessToken(null);
      return null;
    }
  },

  async logout(): Promise<void> {
    try {
      await apiFetch<void>('/auth/logout', { method: 'POST' });
    } finally {
      setAccessToken(null);
    }
  },
};
