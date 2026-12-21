import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TasksPage } from './TasksPage';

const mockCategoryList = vi.fn();
const mockCategoryCreate = vi.fn();
const mockCategoryRemove = vi.fn();
const mockTaskList = vi.fn();
const mockTaskCreate = vi.fn();
const mockTaskUpdate = vi.fn();
const mockTaskRemove = vi.fn();
const mockPlansList = vi.fn();
const mockPlansCreate = vi.fn();
const mockSharedWithMe = vi.fn();

vi.mock('../../services/categoryService', () => ({
  categoryService: {
    list: (...args: unknown[]) => mockCategoryList(...args),
    create: (...args: unknown[]) => mockCategoryCreate(...args),
    remove: (...args: unknown[]) => mockCategoryRemove(...args),
  },
}));

vi.mock('../../services/taskService', () => ({
  taskService: {
    list: (...args: unknown[]) => mockTaskList(...args),
    create: (...args: unknown[]) => mockTaskCreate(...args),
    update: (...args: unknown[]) => mockTaskUpdate(...args),
    remove: (...args: unknown[]) => mockTaskRemove(...args),
    createSubtask: vi.fn(),
    updateSubtask: vi.fn(),
    deleteSubtask: vi.fn(),
    uploadAttachments: vi.fn(),
    deleteAttachment: vi.fn(),
  },
}));

vi.mock('../../services/workingPlanService', () => ({
  workingPlanService: {
    list: (...args: unknown[]) => mockPlansList(...args),
    create: (...args: unknown[]) => mockPlansCreate(...args),
  },
}));

vi.mock('../../services/taskShareService', () => ({
  taskShareService: {
    listSharedWithMe: (...args: unknown[]) => mockSharedWithMe(...args),
  },
}));

describe('TasksPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCategoryList.mockResolvedValue([
      { categoryId: 1, userId: 1, categoryName: 'PBKK', createdAt: '2026-12-19T00:00:00Z' },
    ]);
    mockPlansList.mockResolvedValue([]);
    mockSharedWithMe.mockResolvedValue([]);
  });

  it('renders empty state and default filters including Done', async () => {
    mockTaskList.mockResolvedValue([]);
    render(<TasksPage />);

    expect(await screen.findByText(/no tasks yet/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /all tasks/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /uncategorized/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^done$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'PBKK' })).toBeInTheDocument();
  });

  it('creates a task via the 2-step Add Task modal', async () => {
    const user = userEvent.setup();
    mockTaskList.mockResolvedValue([]);
    mockTaskCreate.mockResolvedValue({
      taskId: 10,
      userId: 1,
      categoryId: null,
      category: null,
      title: 'Build Tududu API',
      description: null,
      deadline: null,
      isCompleted: false,
      completedAt: null,
      isSubmitted: false,
      submittedAt: null,
      createdAt: '',
      updatedAt: '',
      subtasks: [],
      attachments: [],
      workingPlans: [],
    });

    render(<TasksPage />);
    await screen.findByText(/no tasks yet/i);

    await user.click(screen.getByRole('button', { name: /add task/i }));
    await user.type(screen.getByLabelText(/task name/i), 'Build Tududu API');
    await user.click(screen.getByRole('button', { name: /^next$/i }));
    expect(screen.getByRole('grid', { name: /existing working plans calendar/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(mockTaskCreate).toHaveBeenCalled();
      expect(screen.getByText('Build Tududu API')).toBeInTheDocument();
    });
  });

  it('displays minimal card info and opens TaskDetailModal on click with status confirmation', async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);

    mockTaskList.mockResolvedValue([
      {
        taskId: 1,
        userId: 1,
        categoryId: null,
        category: null,
        title: 'Submitted Task',
        description: null,
        deadline: null,
        isCompleted: true,
        completedAt: '2026-12-19T00:00:00Z',
        isSubmitted: true,
        submittedAt: '2026-12-19T00:00:00Z',
        createdAt: '',
        updatedAt: '',
        subtasks: [{ subtaskId: 5, taskId: 1, title: 'Step 1', isCompleted: false, createdAt: '' }],
        attachments: [],
        workingPlans: [],
      },
    ]);

    render(<TasksPage />);
    expect(await screen.findByText('Submitted Task')).toBeInTheDocument();
    expect(screen.getByText('0% Completed')).toBeInTheDocument();
    expect(screen.getByText('0/1 Subtasks Completed')).toBeInTheDocument();
    expect(screen.getByText('Status : Submitted')).toBeInTheDocument();

    // Clicking card opens TaskDetailModal
    await user.click(screen.getAllByRole('button', { name: /submitted task/i })[0]);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /revert to completed - not submitted/i }));
    expect(confirmSpy).toHaveBeenCalled();
    expect(mockTaskUpdate).not.toHaveBeenCalled();

    confirmSpy.mockRestore();
  });

  it('switches to deadline Calendar View using icon toggle', async () => {
    const user = userEvent.setup();
    mockTaskList.mockResolvedValue([
      {
        taskId: 2,
        userId: 1,
        categoryId: null,
        category: null,
        title: 'Deadline Task',
        description: null,
        deadline: '2026-12-25T00:00:00.000Z',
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

    render(<TasksPage />);
    expect(await screen.findByText('Deadline Task')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /calendar view/i }));
    expect(screen.getByRole('grid', { name: /my tasks deadline calendar/i })).toBeInTheDocument();
  });
});
