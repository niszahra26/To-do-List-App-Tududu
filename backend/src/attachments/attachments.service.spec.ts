import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { TaskAccessService } from '../common/auth/task-access.service';
import { LocalStorageService } from '../common/storage/local-storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { AttachmentsService, MAX_ATTACHMENT_SIZE_BYTES } from './attachments.service';

const PDF_BUFFER = Buffer.from('%PDF-1.4\n...');
const PNG_BUFFER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);

describe('AttachmentsService', () => {
  let service: AttachmentsService;
  let prisma: {
    task: { findUnique: jest.Mock };
    taskShare: { findUnique: jest.Mock };
    attachment: {
      count: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      delete: jest.Mock;
    };
  };
  let storage: { saveFile: jest.Mock; resolveSafePath: jest.Mock; deleteFile: jest.Mock };

  beforeEach(async () => {
    prisma = {
      task: { findUnique: jest.fn() },
      taskShare: { findUnique: jest.fn().mockResolvedValue(null) },
      attachment: {
        count: jest.fn().mockResolvedValue(0),
        findUnique: jest.fn(),
        create: jest.fn(),
        delete: jest.fn(),
      },
    };
    storage = {
      saveFile: jest.fn().mockResolvedValue('safe-uuid.pdf'),
      resolveSafePath: jest.fn().mockReturnValue('/uploads/safe-uuid.pdf'),
      deleteFile: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AttachmentsService,
        TaskAccessService,
        { provide: PrismaService, useValue: prisma },
        { provide: LocalStorageService, useValue: storage },
      ],
    }).compile();

    service = module.get<AttachmentsService>(AttachmentsService);
  });

  describe('uploadMany', () => {
    it('throws ForbiddenException when task belongs to another user', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 99 });
      await expect(
        service.uploadMany(1, 1, [
          { originalname: 'notes.pdf', mimetype: 'application/pdf', size: 1024, buffer: PDF_BUFFER } as Express.Multer.File,
        ]),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects when task already has 3 attachments or upload exceeds 3', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1 });
      prisma.attachment.count.mockResolvedValue(2);

      await expect(
        service.uploadMany(1, 1, [
          { originalname: 'a.pdf', mimetype: 'application/pdf', size: 100, buffer: PDF_BUFFER } as Express.Multer.File,
          { originalname: 'b.pdf', mimetype: 'application/pdf', size: 100, buffer: PDF_BUFFER } as Express.Multer.File,
        ]),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects files larger than 10 MB', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1 });
      await expect(
        service.uploadMany(1, 1, [
          {
            originalname: 'big.pdf',
            mimetype: 'application/pdf',
            size: MAX_ATTACHMENT_SIZE_BYTES + 1,
            buffer: PDF_BUFFER,
          } as Express.Multer.File,
        ]),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects disallowed extensions or mismatched file content', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1 });
      await expect(
        service.uploadMany(1, 1, [
          { originalname: 'evil.exe', size: 1024, buffer: Buffer.from('mz') } as Express.Multer.File,
        ]),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.uploadMany(1, 1, [
          {
            originalname: 'fake.png',
            mimetype: 'image/png',
            size: 1024,
            buffer: Buffer.from('not-a-png'),
          } as Express.Multer.File,
        ]),
      ).rejects.toThrow(BadRequestException);
    });

    it('saves valid uploaded files with fileSize and canonical mimeType', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1 });
      prisma.attachment.create.mockResolvedValue({
        attachmentId: 5,
        taskId: 1,
        fileName: 'photo.png',
        filePath: 'safe-uuid.png',
        fileSize: PNG_BUFFER.length,
        mimeType: 'image/png',
      });

      const result = await service.uploadMany(1, 1, [
        {
          originalname: '../photo.png',
          mimetype: 'image/png',
          size: PNG_BUFFER.length,
          buffer: PNG_BUFFER,
        } as Express.Multer.File,
      ]);

      expect(storage.saveFile).toHaveBeenCalledTimes(1);
      expect(prisma.attachment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          fileName: 'photo.png',
          fileSize: PNG_BUFFER.length,
          mimeType: 'image/png',
        }),
      });
      expect(result).toHaveLength(1);
    });
  });

  describe('getFileAccessInfo & remove', () => {
    it('serves inline for images/PDFs and forces attachment for docx', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1 });
      prisma.attachment.findUnique.mockResolvedValueOnce({
        attachmentId: 5,
        taskId: 1,
        fileName: 'notes.pdf',
        filePath: 'safe-uuid.pdf',
        mimeType: 'application/pdf',
        task: { userId: 1 },
      });

      const pdfInfo = await service.getFileAccessInfo(1, 5, 'inline');
      expect(pdfInfo).toEqual({
        fileName: 'notes.pdf',
        absolutePath: '/uploads/safe-uuid.pdf',
        mimeType: 'application/pdf',
        disposition: 'inline',
      });

      prisma.attachment.findUnique.mockResolvedValueOnce({
        attachmentId: 6,
        taskId: 1,
        fileName: 'doc.docx',
        filePath: 'safe-uuid.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        task: { userId: 1 },
      });

      const docxInfo = await service.getFileAccessInfo(1, 6, 'inline');
      expect(docxInfo.disposition).toBe('attachment');
    });

    it('throws ForbiddenException for another user attachment', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 99 });
      prisma.attachment.findUnique.mockResolvedValue({
        attachmentId: 5,
        taskId: 1,
        fileName: 'notes.pdf',
        filePath: 'safe-uuid.pdf',
        task: { userId: 99 },
      });

      await expect(service.getFileAccessInfo(1, 5)).rejects.toThrow(ForbiddenException);
    });

    it('deletes attachment record and removes file from storage', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1 });
      prisma.attachment.findUnique.mockResolvedValue({
        attachmentId: 5,
        taskId: 1,
        filePath: 'safe-uuid.pdf',
        task: { userId: 1 },
      });
      prisma.attachment.delete.mockResolvedValue({});

      await service.remove(1, 5);

      expect(prisma.attachment.delete).toHaveBeenCalledWith({ where: { attachmentId: 5 } });
      expect(storage.deleteFile).toHaveBeenCalledWith('safe-uuid.pdf');
    });
  });
});
