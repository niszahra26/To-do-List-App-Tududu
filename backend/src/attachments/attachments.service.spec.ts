import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { LocalStorageService } from '../common/storage/local-storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { AttachmentsService } from './attachments.service';

describe('AttachmentsService', () => {
  let service: AttachmentsService;
  let prisma: {
    task: { findUnique: jest.Mock };
    attachment: { findUnique: jest.Mock; create: jest.Mock; delete: jest.Mock };
  };
  let storage: { saveFile: jest.Mock; resolveSafePath: jest.Mock; deleteFile: jest.Mock };

  beforeEach(async () => {
    prisma = {
      task: { findUnique: jest.fn() },
      attachment: { findUnique: jest.fn(), create: jest.fn(), delete: jest.fn() },
    };
    storage = {
      saveFile: jest.fn().mockResolvedValue('safe-uuid.pdf'),
      resolveSafePath: jest.fn().mockReturnValue('/uploads/safe-uuid.pdf'),
      deleteFile: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AttachmentsService,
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
          { originalname: 'notes.pdf', size: 1024, buffer: Buffer.from('pdf') } as Express.Multer.File,
        ]),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects disallowed file extensions', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1 });
      await expect(
        service.uploadMany(1, 1, [
          { originalname: 'evil.exe', size: 1024, buffer: Buffer.from('mz') } as Express.Multer.File,
        ]),
      ).rejects.toThrow(BadRequestException);
    });

    it('saves valid uploaded files and records attachment metadata', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1 });
      prisma.attachment.create.mockResolvedValue({
        attachmentId: 5,
        taskId: 1,
        fileName: 'notes.pdf',
        filePath: 'safe-uuid.pdf',
      });

      const result = await service.uploadMany(1, 1, [
        { originalname: '../notes.pdf', size: 1024, buffer: Buffer.from('pdf') } as Express.Multer.File,
      ]);

      expect(storage.saveFile).toHaveBeenCalledTimes(1);
      expect(result).toHaveLength(1);
    });
  });

  describe('remove', () => {
    it('deletes attachment record and removes file from storage', async () => {
      prisma.attachment.findUnique.mockResolvedValue({
        attachmentId: 5,
        filePath: 'safe-uuid.pdf',
        task: { userId: 1 },
      });
      prisma.attachment.delete.mockResolvedValue({});

      await service.remove(1, 5);

      expect(prisma.attachment.delete).toHaveBeenCalledWith({ where: { attachmentId: 5 } });
      expect(storage.deleteFile).toHaveBeenCalledWith('safe-uuid.pdf');
    });
  });

  describe('getDownloadInfo', () => {
    it('returns fileName and safe absolutePath for owned attachment', async () => {
      prisma.attachment.findUnique.mockResolvedValue({
        attachmentId: 5,
        fileName: 'notes.pdf',
        filePath: 'safe-uuid.pdf',
        task: { userId: 1 },
      });

      const info = await service.getDownloadInfo(1, 5);
      expect(info).toEqual({ fileName: 'notes.pdf', absolutePath: '/uploads/safe-uuid.pdf' });
    });

    it('throws ForbiddenException for another user attachment', async () => {
      prisma.attachment.findUnique.mockResolvedValue({
        attachmentId: 5,
        fileName: 'notes.pdf',
        filePath: 'safe-uuid.pdf',
        task: { userId: 99 },
      });

      await expect(service.getDownloadInfo(1, 5)).rejects.toThrow(ForbiddenException);
    });
  });
});
