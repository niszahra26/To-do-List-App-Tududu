import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { SharedTaskPage } from './SharedTaskPage';

const mockGetByToken = vi.fn();
const mockUpdateByToken = vi.fn();

vi.mock('../../services/taskShareService', () => ({
  taskShareService: {
    getByToken: (...args: unknown[]) => mockGetByToken(...args),
    updateByToken: (...args: unknown[]) => mockUpdateByToken(...args),
  },
}));

function renderWithToken(token: string) {
  return render(
    <MemoryRouter initialEntries={[`/shared/${token}`]}>
      <Routes>
        <Route path="/shared/:token" element={<SharedTaskPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('SharedTaskPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays read-only view when permission is VIEWER', async () => {
    mockGetByToken.mockResolvedValue({
      permission: 'VIEWER',
      expiresAt: '2027-01-18T00:00:00.000Z',
      task: {
        taskId: 1,
        userId: 2,
        categoryId: null,
        title: 'Shared Lecture Notes',
        description: 'Read only',
        deadline: '2026-12-30T00:00:00.000Z',
        isCompleted: false,
        completedAt: null,
        isSubmitted: false,
        submittedAt: null,
        createdAt: '',
        updatedAt: '',
        subtasks: [],
      },
    });

    renderWithToken('viewer-token');

    expect(await screen.findByText('Shared Lecture Notes')).toBeInTheDocument();
    expect(screen.getByText(/VIEWER/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /save changes/i })).not.toBeInTheDocument();
  });

  it('allows EDITOR to update the shared task', async () => {
    const user = userEvent.setup();
    mockGetByToken.mockResolvedValue({
      permission: 'EDITOR',
      expiresAt: '2027-01-18T00:00:00.000Z',
      task: {
        taskId: 1,
        userId: 2,
        categoryId: null,
        title: 'Shared Draft',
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
    });
    mockUpdateByToken.mockResolvedValue({
      taskId: 1,
      title: 'Edited Draft',
      isCompleted: true,
    });

    renderWithToken('editor-token');
    const titleInput = await screen.findByLabelText(/task title/i);
    await user.clear(titleInput);
    await user.type(titleInput, 'Edited Draft');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(mockUpdateByToken).toHaveBeenCalledWith('editor-token', {
        title: 'Edited Draft',
        isCompleted: false,
      });
    });
  });

  it('shows error message when link is expired or revoked', async () => {
    mockGetByToken.mockRejectedValue(new Error('Share link has expired'));

    renderWithToken('expired-token');

    expect(await screen.findByRole('alert')).toHaveTextContent('Share link has expired');
  });
});
