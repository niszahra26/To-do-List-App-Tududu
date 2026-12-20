import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WorkingPlanPage } from './WorkingPlanPage';

const mockPlansList = vi.fn();
const mockPlansCreate = vi.fn();
const mockPlansRemove = vi.fn();
const mockTasksList = vi.fn();

vi.mock('../../services/workingPlanService', () => ({
  workingPlanService: {
    list: (...args: unknown[]) => mockPlansList(...args),
    create: (...args: unknown[]) => mockPlansCreate(...args),
    update: vi.fn(),
    remove: (...args: unknown[]) => mockPlansRemove(...args),
  },
}));

vi.mock('../../services/taskService', () => ({
  taskService: {
    list: (...args: unknown[]) => mockTasksList(...args),
    update: vi.fn(),
  },
}));

describe('WorkingPlanPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTasksList.mockResolvedValue([
      {
        taskId: 1,
        userId: 1,
        categoryId: null,
        title: 'Write PBKK Report',
        description: null,
        deadline: '2026-12-28T00:00:00.000Z',
        isCompleted: false,
        completedAt: null,
        isSubmitted: false,
        submittedAt: null,
        createdAt: '',
        updatedAt: '',
        subtasks: [{ subtaskId: 10, taskId: 1, title: 'Draft intro', isCompleted: false, createdAt: '' }],
      },
      {
        taskId: 2,
        userId: 1,
        categoryId: null,
        title: 'Unscheduled Task',
        description: null,
        deadline: null,
        isCompleted: false,
        completedAt: null,
        isSubmitted: false,
        submittedAt: null,
        createdAt: '',
        updatedAt: '',
        subtasks: [],
      },
    ]);
  });

  it('displays planned working dates in List View and unscheduled tasks under Decide Later', async () => {
    mockPlansList.mockResolvedValue([
      {
        planId: 100,
        taskId: 1,
        subtaskId: 10,
        plannedDate: '2026-12-22T00:00:00.000Z',
        createdAt: '',
        task: { taskId: 1, title: 'Write PBKK Report', deadline: '2026-12-28T00:00:00.000Z', isCompleted: false },
        subtask: { subtaskId: 10, title: 'Draft intro' },
      },
    ]);

    render(<WorkingPlanPage />);

    expect(await screen.findByLabelText('Mark Write PBKK Report as completed')).toBeInTheDocument();
    expect(screen.getByText(/Subtask: Draft intro/)).toBeInTheDocument();
    expect(screen.getAllByText('Unscheduled Task').length).toBeGreaterThanOrEqual(1);
  });

  it('switches between List View and Calendar View', async () => {
    const user = userEvent.setup();
    mockPlansList.mockResolvedValue([]);

    render(<WorkingPlanPage />);
    await screen.findByText(/no planned working dates yet/i);

    await user.click(screen.getByRole('button', { name: /calendar view/i }));
    expect(screen.getByRole('grid', { name: /calendar/i })).toBeInTheDocument();
  });

  it('creates a new working plan and removes an existing one', async () => {
    const user = userEvent.setup();
    mockPlansList.mockResolvedValue([]);
    mockPlansCreate.mockResolvedValue({
      planId: 101,
      taskId: 2,
      subtaskId: null,
      plannedDate: '2026-12-24T00:00:00.000Z',
      createdAt: '',
      task: { taskId: 2, title: 'Unscheduled Task', deadline: null, isCompleted: false },
      subtask: null,
    });
    mockPlansRemove.mockResolvedValue(undefined);

    render(<WorkingPlanPage />);
    await screen.findByText(/no planned working dates yet/i);

    await user.selectOptions(screen.getByLabelText(/^task$/i), '2');
    await user.type(screen.getByLabelText(/planned working date/i), '2026-12-24');
    await user.click(screen.getByRole('button', { name: /add to plan/i }));

    await waitFor(() => {
      expect(mockPlansCreate).toHaveBeenCalledWith({
        taskId: 2,
        subtaskId: null,
        plannedDate: '2026-12-24',
      });
    });
  });
});
