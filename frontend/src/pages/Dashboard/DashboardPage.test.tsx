import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { DashboardPage } from './DashboardPage';

const mockTasksList = vi.fn();
const mockTasksCreate = vi.fn();
const mockTasksUpdate = vi.fn();
const mockPlansList = vi.fn();
const mockPlansCreate = vi.fn();
const mockCategoriesList = vi.fn();

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    user: { userId: 1, name: 'Nisrina', email: 'student@its.ac.id' },
    isLoading: false,
  }),
}));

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
    create: (...args: unknown[]) => mockPlansCreate(...args),
  },
}));

vi.mock('../../services/categoryService', () => ({
  categoryService: {
    list: (...args: unknown[]) => mockCategoriesList(...args),
  },
}));

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCategoriesList.mockResolvedValue([]);
  });

  it('renders greeting, date, and empty states when no tasks or today plans exist', async () => {
    mockTasksList.mockResolvedValue([]);
    mockPlansList.mockResolvedValue([]);

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Nisrina!/i)).toBeInTheDocument();
    expect(screen.getByText(/nothing planned for today/i)).toBeInTheDocument();
    expect(screen.getByText(/no upcoming deadlines/i)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /go to my tasks/i })).not.toBeInTheDocument();
  });

  it('displays today planned tasks, opens TaskDetailModal on click, and toggles completion', async () => {
    const user = userEvent.setup();
    const today = new Date().toISOString().slice(0, 10);

    mockTasksList.mockResolvedValue([
      {
        taskId: 1,
        userId: 1,
        categoryId: null,
        title: 'Submit PBKK Assignment',
        description: 'Details here',
        deadline: '2026-12-30T00:00:00.000Z',
        isCompleted: false,
        completedAt: null,
        isSubmitted: false,
        submittedAt: null,
        createdAt: '',
        updatedAt: '',
        subtasks: [],
        attachments: [],
        workingPlans: [],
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
      subtasks: [],
      attachments: [],
      workingPlans: [],
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    const checkboxes = await screen.findAllByLabelText(/mark submit pbkk assignment as completed/i);
    await user.click(checkboxes[0]);

    await waitFor(() => {
      expect(mockTasksUpdate).toHaveBeenCalledWith(1, { isCompleted: true });
    });

    const itemButtons = screen.getAllByRole('button', { name: 'Submit PBKK Assignment' });
    await user.click(itemButtons[0]);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('opens Add To-do List modal and auto-assigns today working plan on save', async () => {
    const user = userEvent.setup();
    mockTasksList.mockResolvedValue([]);
    mockPlansList.mockResolvedValue([]);
    mockTasksCreate.mockResolvedValue({
      taskId: 5,
      userId: 1,
      categoryId: null,
      title: 'Today Task',
      description: null,
      deadline: null,
      isCompleted: false,
      completedAt: null,
      isSubmitted: false,
      submittedAt: null,
      createdAt: '',
      updatedAt: '',
    });
    mockPlansCreate.mockResolvedValue({
      planId: 20,
      taskId: 5,
      subtaskId: null,
      plannedDate: '2026-12-20T00:00:00.000Z',
      createdAt: '',
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );
    await screen.findByText(/nothing planned for today/i);

    await user.click(screen.getByRole('button', { name: /add to-do list/i }));
    await user.type(screen.getByLabelText(/task name/i), 'Today Task');
    await user.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(mockTasksCreate).toHaveBeenCalledWith({
        title: 'Today Task',
        description: undefined,
        deadline: undefined,
      });
      expect(mockPlansCreate).toHaveBeenCalled();
    });
  });
});
