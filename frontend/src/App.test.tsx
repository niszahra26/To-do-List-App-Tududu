import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from './App';

vi.mock('./hooks/useAuth', () => ({
  useAuth: () => ({
    user: { userId: 1, name: 'Nisrina', email: 'student@its.ac.id' },
    isLoading: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  }),
}));

vi.mock('./pages/Dashboard/DashboardPage', () => ({
  DashboardPage: () => <h1>Dashboard</h1>,
}));

describe('AppRoutes', () => {
  it('renders the three primary navigation links and Dashboard when authenticated', () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My Tasks' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Working Plan' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
  });
});
