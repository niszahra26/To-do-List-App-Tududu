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
const mockSubtaskCreate = vi.fn();
const mockSubtaskUpdate = vi.fn();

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
    createSubtask: (...args: unknown[]) => mockSubtaskCreate(...args),
    updateSubtask: (...args: unknown[]) => mockSubtaskUpdate(...args),
    deleteSubtask: vi.fn(),
    uploadAttachments: vi.fn(),
    deleteAttachment: vi.fn(),
  },
}));

describe('TasksPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCategoryList.mockResolvedValue([
      { categoryId: 1, userId: 1, categoryName: 'PBKK', createdAt: '2026-12-19T00:00:00Z' },
    ]);
  });

  it('renders empty state when no tasks exist', async () => {
    mockTaskList.mockResolvedValue([]);
    render(<TasksPage />);

    expect(await screen.findByText(/no tasks yet/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /all tasks/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /uncategorized/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'PBKK' })).toBeInTheDocument();
  });

  it('creates a new task and displays it in the list', async () => {
    const user = userEvent.setup();
    mockTaskList.mockResolvedValue([]);
    mockTaskCreate.mockResolvedValue({
      taskId: 10,
      userId: 1,
      categoryId: 1,
      category: { categoryId: 1, userId: 1, categoryName: 'PBKK', createdAt: '' },
      title: 'Build Tududu API',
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
    });

    render(<TasksPage />);
    await screen.findByText(/no tasks yet/i);

    await user.type(screen.getByLabelText(/task title/i), 'Build Tududu API');
    await user.click(screen.getByRole('button', { name: /add task/i }));

    await waitFor(() => {
      expect(mockTaskCreate).toHaveBeenCalled();
      expect(screen.getByText('Build Tududu API')).toBeInTheDocument();
    });
  });

  it('requires confirmation before reverting submitted status and keeps subtask completion independent', async () => {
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
      },
    ]);

    render(<TasksPage />);
    expect(await screen.findByText('Submitted Task')).toBeInTheDocument();
    expect(screen.getByText('0/1 subtasks')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /submitted/i }));
    expect(confirmSpy).toHaveBeenCalled();
    expect(mockTaskUpdate).not.toHaveBeenCalled();

    confirmSpy.mockRestore();
  });

  it('switches to deadline Calendar View inside My Tasks', async () => {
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
      },
    ]);

    render(<TasksPage />);
    expect(await screen.findByText('Deadline Task')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /calendar view/i }));
    expect(screen.getByRole('grid', { name: /my tasks deadline calendar/i })).toBeInTheDocument();
  });
});
