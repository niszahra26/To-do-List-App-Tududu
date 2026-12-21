import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SharedWithYouPage } from './SharedWithYouPage';

const mockListSharedWithMe = vi.fn();
const mockAccept = vi.fn();
const mockDecline = vi.fn();
const mockShowSuccess = vi.fn();

vi.mock('../../services/taskShareService', () => ({
  taskShareService: {
    listSharedWithMe: () => mockListSharedWithMe(),
    accept: (id: number) => mockAccept(id),
    decline: (id: number) => mockDecline(id),
  },
}));

vi.mock('../../services/taskService', () => ({
  taskService: {
    getOne: vi.fn(),
  },
}));

vi.mock('../../components/Toast/useToast', () => ({
  useToast: () => ({
    showSuccess: mockShowSuccess,
    showError: vi.fn(),
  }),
}));

describe('SharedWithYouPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders accepted shared tasks and pending requests separately, and accepts an invitation', async () => {
    mockListSharedWithMe
      .mockResolvedValueOnce({
        accepted: [
          {
            shareId: 1,
            permission: 'EDITOR',
            respondedAt: '2026-12-20T00:00:00.000Z',
            createdAt: '2026-12-20T00:00:00.000Z',
            ownerName: 'Alice',
            task: {
              taskId: 10,
              userId: 1,
              categoryId: null,
              title: 'Group Report',
              description: null,
              deadline: null,
              deadlineTime: null,
              isCompleted: false,
              completedAt: null,
              isSubmitted: false,
              submittedAt: null,
              createdAt: '2026-12-20T00:00:00.000Z',
              updatedAt: '2026-12-20T00:00:00.000Z',
            },
          },
        ],
        pending: [
          {
            shareId: 2,
            taskTitle: 'Lab Assignment',
            senderName: 'Bob',
            createdAt: '2026-12-20T00:00:00.000Z',
          },
        ],
      })
      .mockResolvedValueOnce({ accepted: [], pending: [] });
    mockAccept.mockResolvedValue(undefined);

    render(<SharedWithYouPage />);

    expect(await screen.findByText('Group Report')).toBeInTheDocument();
    expect(screen.getByText('Owner: Alice')).toBeInTheDocument();
    expect(screen.getByText('Editor')).toBeInTheDocument();

    expect(screen.getByText('Lab Assignment')).toBeInTheDocument();
    expect(screen.getByText('Shared by Bob')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));

    await waitFor(() => {
      expect(mockAccept).toHaveBeenCalledWith(2);
      expect(mockShowSuccess).toHaveBeenCalledWith('Invitation accepted');
    });
  });
});
