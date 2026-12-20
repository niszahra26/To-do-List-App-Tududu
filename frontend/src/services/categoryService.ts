import { Category } from '../types';
import { apiFetch } from './apiClient';

export const categoryService = {
  list(): Promise<Category[]> {
    return apiFetch<Category[]>('/categories');
  },

  create(categoryName: string): Promise<Category> {
    return apiFetch<Category>('/categories', {
      method: 'POST',
      body: JSON.stringify({ categoryName }),
    });
  },

  rename(categoryId: number, categoryName: string): Promise<Category> {
    return apiFetch<Category>(`/categories/${categoryId}`, {
      method: 'PATCH',
      body: JSON.stringify({ categoryName }),
    });
  },

  remove(categoryId: number): Promise<void> {
    return apiFetch<void>(`/categories/${categoryId}`, {
      method: 'DELETE',
    });
  },
};
