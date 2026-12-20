import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Attachment } from '../../types';
import {
  MAX_ATTACHMENT_SIZE_BYTES,
  formatFileSize,
  validateAttachmentSelection,
} from '../../utils/attachments';
import { AttachmentList } from './AttachmentList';

const mockFetchAttachmentBlob = vi.fn();

vi.mock('../../services/taskService', () => ({
  taskService: {
    fetchAttachmentBlob: (...args: unknown[]) => mockFetchAttachmentBlob(...args),
  },
}));

const sampleAttachments: Attachment[] = [
  {
    attachmentId: 1,
    taskId: 10,
    fileName: 'diagram.png',
    filePath: '/uploads/1-diagram.png',
    fileSize: 1_572_864,
    mimeType: 'image/png',
    uploadedAt: '2026-12-20T00:00:00.000Z',
  },
  {
    attachmentId: 2,
    taskId: 10,
    fileName: 'syllabus.pdf',
    filePath: '/uploads/2-syllabus.pdf',
    fileSize: 512_000,
    mimeType: 'application/pdf',
    uploadedAt: '2026-12-20T00:00:00.000Z',
  },
  {
    attachmentId: 3,
    taskId: 10,
    fileName: 'report.docx',
    filePath: '/uploads/3-report.docx',
    fileSize: 24_576,
    mimeType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    uploadedAt: '2026-12-20T00:00:00.000Z',
  },
];

describe('attachments utils', () => {
  it('enforces max 3 attachments including existing count', () => {
    const f1 = new File(['a'], 'a.png', { type: 'image/png' });
    const f2 = new File(['b'], 'b.pdf', { type: 'application/pdf' });
    expect(validateAttachmentSelection([f1, f2], 2)).toBe(
      'A task can have a maximum of 3 attachments.',
    );
  });

  it('rejects unsupported file formats', () => {
    const bad = new File(['x'], 'script.exe', { type: 'application/octet-stream' });
    expect(validateAttachmentSelection([bad], 0)).toBe('Unsupported file format.');
  });

  it('rejects files larger than 10 MB', () => {
    const oversized = new File(['x'], 'big.pdf', { type: 'application/pdf' });
    Object.defineProperty(oversized, 'size', { value: MAX_ATTACHMENT_SIZE_BYTES + 1 });
    expect(validateAttachmentSelection([oversized], 0)).toBe(
      'File size exceeds the 10 MB limit.',
    );
  });

  it('accepts valid files and formats sizes', () => {
    const ok = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    expect(validateAttachmentSelection([ok], 1)).toBeNull();
    expect(formatFileSize(1_572_864)).toBe('1.5 MB');
    expect(formatFileSize(512_000)).toBe('500 KB');
  });
});

describe('AttachmentList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(() => 'blob:mock-url'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    });
  });

  it('renders empty message when there are no attachments', () => {
    render(<AttachmentList attachments={[]} onDelete={vi.fn()} />);
    expect(screen.getByText(/no attachments yet/i)).toBeInTheDocument();
  });

  it('renders cards with name, extension, size, and triggers image preview modal', async () => {
    mockFetchAttachmentBlob.mockResolvedValue(new Blob(['img'], { type: 'image/png' }));

    render(<AttachmentList attachments={sampleAttachments} onDelete={vi.fn()} />);

    expect(screen.getByText('diagram.png')).toBeInTheDocument();
    expect(screen.getByText('PNG')).toBeInTheDocument();
    expect(screen.getByText('1.5 MB')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /preview diagram\.png/i }));

    await waitFor(() => {
      expect(mockFetchAttachmentBlob).toHaveBeenCalledWith(1, 'inline');
      expect(screen.getByRole('img', { name: 'diagram.png' })).toBeInTheDocument();
    });
  });

  it('opens PDF in a new tab and downloads DOCX as attachment', async () => {
    const openSpy = vi.fn(() => ({}) as Window);
    vi.stubGlobal('open', openSpy);
    mockFetchAttachmentBlob.mockResolvedValue(new Blob(['data']));

    render(<AttachmentList attachments={sampleAttachments} onDelete={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /open pdf syllabus\.pdf/i }));
    await waitFor(() => {
      expect(mockFetchAttachmentBlob).toHaveBeenCalledWith(2, 'inline');
      expect(openSpy).toHaveBeenCalledWith('blob:mock-url', '_blank', 'noopener,noreferrer');
    });

    fireEvent.click(screen.getByRole('button', { name: /download report\.docx/i }));
    await waitFor(() => {
      expect(mockFetchAttachmentBlob).toHaveBeenCalledWith(3, 'attachment');
    });
  });

  it('calls onDelete when Remove button is clicked', () => {
    const onDelete = vi.fn();
    render(<AttachmentList attachments={sampleAttachments} onDelete={onDelete} />);

    fireEvent.click(screen.getByRole('button', { name: /remove syllabus\.pdf/i }));
    expect(onDelete).toHaveBeenCalledWith(2);
  });
});
