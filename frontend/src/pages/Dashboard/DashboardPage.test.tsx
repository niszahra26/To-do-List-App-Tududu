import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { DashboardPage } from './DashboardPage';

const mockTasksList = vi.fn();
const mockTasksCreate = vi.fn();
const mockTasksUpdate = vi.fn();
const mockPlansList = vi.fn();

vi.mock('../../services/taskService', () => ({
  taskService: {
    list: (...args: unknown[]) => mockTasksList(...args),
    create: (...args: unknown[]) => mockTasksCreate(...args),
    update: (...args: unknown[]) => mockTasksUpdate(...args),
  },
}));

vi.mock('../../services/workingPlanService', () => ({
  workingPlanService: {
    list: (...args: unknown[]) => mockPlansList(...args),
  },
}));

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders empty states when no tasks or today plans exist', async () => {
    mockTasksList.mockResolvedValue([]);
    mockPlansList.mockResolvedValue([]);

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/nothing planned for today/i)).toBeInTheDocument();
    expect(screen.getByText(/no upcoming deadlines/i)).toBeInTheDocument();
  });

  it('displays today planned tasks, upcoming deadlines, and toggles completion', async () => {
    const user = userEvent.setup();
    const today = new Date().toISOString().slice(0, 10);

    mockTasksList.mockResolvedValue([
      {
        taskId: 1,
        userId: 1,
        categoryId: null,
        title: 'Submit PBKK Assignment',
        description: null,
        deadline: '2026-12-30T00:00:00.000Z',
        isCompleted: false,
        completedAt: null,
        isSubmitted: false,
        submittedAt: null,
        createdAt: '',
        updatedAt: '',
      },
    ]);

    mockPlansList.mockResolvedValue([
      {
        planId: 10,
        taskId: 1,
        subtaskId: null,
        plannedDate: `${today}T00:00:00.000Z`,
        createdAt: '',
        task: {
          taskId: 1,
          title: 'Submit PBKK Assignment',
          isCompleted: false,
          deadline: '2026-12-30T00:00:00.000Z',
        },
        subtask: null,
      },
    ]);

    mockTasksUpdate.mockResolvedValue({
      taskId: 1,
      title: 'Submit PBKK Assignment',
      isCompleted: true,
      deadline: '2026-12-30T00:00:00.000Z',
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    const checkbox = await screen.findByLabelText(/mark submit pbkk assignment as completed/i);
    await user.click(checkbox);

    await waitFor(() => {
      expect(mockTasksUpdate).toHaveBeenCalledWith(1, { isCompleted: true });
    });
  });

  it('allows quick task creation from Dashboard', async () => {
    const user = userEvent.setup();
    mockTasksList.mockResolvedValue([]);
    mockPlansList.mockResolvedValue([]);
    mockTasksCreate.mockResolvedValue({
      taskId: 5,
      userId: 1,
      categoryId: null,
      title: 'Quick Task',
      description: null,
      deadline: null,
      isCompleted: false,
      completedAt: null,
      isSubmitted: false,
      submittedAt: null,
      createdAt: '',
      updatedAt: '',
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );
    await screen.findByText(/nothing planned for today/i);

    await user.type(screen.getByLabelText(/quick add task/i), 'Quick Task');
    await user.click(screen.getByRole('button', { name: /add task/i }));

    await waitFor(() => {
      expect(mockTasksCreate).toHaveBeenCalledWith({ title: 'Quick Task' });
    });
  });
});
