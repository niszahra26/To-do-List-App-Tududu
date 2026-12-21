import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProfilePage } from './ProfilePage';

const mockUpdateMe = vi.fn();
const mockUpdateUser = vi.fn();
const mockShowSuccess = vi.fn();

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    user: { userId: 1, name: 'Nisrina', email: 'student@its.ac.id' },
    updateUser: mockUpdateUser,
  }),
}));

vi.mock('../../components/Toast/useToast', () => ({
  useToast: () => ({ showSuccess: mockShowSuccess }),
}));

vi.mock('../../services/userService', () => ({
  userService: {
    updateMe: (...args: unknown[]) => mockUpdateMe(...args),
  },
}));

describe('ProfilePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays current username and email', () => {
    render(<ProfilePage />);
    expect(screen.getByText('Nisrina')).toBeInTheDocument();
    expect(screen.getByText('student@its.ac.id')).toBeInTheDocument();
  });

  it('validates input, saves profile updates, and discards on Cancel', async () => {
    const user = userEvent.setup();
    mockUpdateMe.mockResolvedValue({
      userId: 1,
      name: 'Nisrina Z',
      email: 'new@its.ac.id',
    });

    render(<ProfilePage />);

    // Cancel discards unsaved edits
    await user.click(screen.getByRole('button', { name: /edit profile/i }));
    await user.clear(screen.getByLabelText(/username/i));
    await user.type(screen.getByLabelText(/username/i), 'Temp');
    await user.click(screen.getByRole('button', { name: /cancel/i }));
    expect(screen.getByText('Nisrina')).toBeInTheDocument();

    // Save updates profile and triggers toast
    await user.click(screen.getByRole('button', { name: /edit profile/i }));
    await user.clear(screen.getByLabelText(/username/i));
    await user.type(screen.getByLabelText(/username/i), 'Nisrina Z');
    await user.clear(screen.getByLabelText(/email address/i));
    await user.type(screen.getByLabelText(/email address/i), 'new@its.ac.id');
    await user.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(mockUpdateMe).toHaveBeenCalledWith({
        name: 'Nisrina Z',
        email: 'new@its.ac.id',
      });
      expect(mockUpdateUser).toHaveBeenCalled();
      expect(mockShowSuccess).toHaveBeenCalledWith('Profile updated');
    });
  });
});
