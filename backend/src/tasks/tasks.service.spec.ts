import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { TaskAccessService } from '../common/auth/task-access.service';
import { LocalStorageService } from '../common/storage/local-storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { TasksService } from './tasks.service';

describe('TasksService', () => {
  let service: TasksService;
  let prisma: {
    task: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    category: {
      findUnique: jest.Mock;
    };
    attachment: {
      findMany: jest.Mock;
    };
    taskShare: {
      findUnique: jest.Mock;
    };
  };
  let storage: { deleteFile: jest.Mock };

  beforeEach(async () => {
    prisma = {
      task: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      category: { findUnique: jest.fn() },
      attachment: { findMany: jest.fn().mockResolvedValue([]) },
      taskShare: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    storage = { deleteFile: jest.fn().mockResolvedValue(undefined) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TasksService,
        TaskAccessService,
        { provide: PrismaService, useValue: prisma },
        { provide: LocalStorageService, useValue: storage },
      ],
    }).compile();

    service = module.get<TasksService>(TasksService);
  });

  describe('findAllForUser', () => {
    it('filters by uncategorized when categoryFilter is uncategorized', async () => {
      prisma.task.findMany.mockResolvedValue([]);

      await service.findAllForUser(1, { category: 'uncategorized' });

      expect(prisma.task.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ userId: 1, categoryId: null }),
        }),
      );
    });

    it('filters by numeric categoryId and search query', async () => {
      prisma.task.findMany.mockResolvedValue([]);

      await service.findAllForUser(1, { category: '3', search: 'essay' });

      expect(prisma.task.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            userId: 1,
            categoryId: 3,
            OR: [
              { title: { contains: 'essay' } },
              { description: { contains: 'essay' } },
            ],
          }),
        }),
      );
    });
  });

  describe('create', () => {
    it('rejects assigning a category owned by another user', async () => {
      prisma.category.findUnique.mockResolvedValue({ categoryId: 10, userId: 99 });

      await expect(
        service.create(1, { title: 'Task A', categoryId: 10 }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('throws BadRequestException when deadline is provided without deadlineTime', async () => {
      await expect(
        service.create(1, { title: 'Task A', deadline: '2026-12-25' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('creates a task with parsed deadline, deadlineTime, and owned category', async () => {
      prisma.category.findUnique.mockResolvedValue({ categoryId: 10, userId: 1 });
      prisma.task.create.mockResolvedValue({ taskId: 1, userId: 1, title: 'Task A' });

      await service.create(1, {
        title: '  Task A ',
        categoryId: 10,
        deadline: '2026-12-25',
        deadlineTime: '23:59',
      });

      expect(prisma.task.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 1,
            categoryId: 10,
            title: 'Task A',
            deadline: new Date('2026-12-25T00:00:00.000Z'),
            deadlineTime: '23:59',
          }),
        }),
      );
    });
  });

  describe('update', () => {
    const existingTask = {
      taskId: 1,
      userId: 1,
      categoryId: null,
      title: 'Existing',
      description: null,
      deadline: null,
      isCompleted: false,
      completedAt: null,
      isSubmitted: false,
      submittedAt: null,
    };

    it('throws BadRequestException when marking submitted while incomplete', async () => {
      prisma.task.findUnique.mockResolvedValue(existingTask);

      await expect(service.update(1, 1, { isSubmitted: true })).rejects.toThrow(BadRequestException);
    });

    it('allows editing a completed task and marking it submitted', async () => {
      prisma.task.findUnique.mockResolvedValue({
        ...existingTask,
        isCompleted: true,
        completedAt: new Date(),
      });
      prisma.task.update.mockResolvedValue({ ...existingTask, isCompleted: true, isSubmitted: true });

      await service.update(1, 1, { title: 'Updated Completed', isSubmitted: true });

      expect(prisma.task.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            title: 'Updated Completed',
            isSubmitted: true,
            submittedAt: expect.any(Date),
          }),
        }),
      );
    });

    it('clears isSubmitted and submittedAt when a completed task is un-completed', async () => {
      prisma.task.findUnique.mockResolvedValue({
        ...existingTask,
        isCompleted: true,
        completedAt: new Date(),
        isSubmitted: true,
        submittedAt: new Date(),
      });
      prisma.task.update.mockResolvedValue({});

      await service.update(1, 1, { isCompleted: false });

      expect(prisma.task.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            isCompleted: false,
            completedAt: null,
            isSubmitted: false,
            submittedAt: null,
          }),
        }),
      );
    });
  });

  describe('remove', () => {
    it('throws NotFoundException when task does not exist', async () => {
      prisma.task.findUnique.mockResolvedValue(null);
      await expect(service.remove(1, 404)).rejects.toThrow(NotFoundException);
    });

    it('deletes owned task and cleans up attachment files from storage', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1 });
      prisma.attachment.findMany.mockResolvedValue([{ filePath: 'stored-1.pdf' }]);
      prisma.task.delete.mockResolvedValue({});

      await service.remove(1, 1);

      expect(prisma.task.delete).toHaveBeenCalledWith({ where: { taskId: 1 } });
      expect(storage.deleteFile).toHaveBeenCalledWith('stored-1.pdf');
    });
  });

  describe('findOneForUser', () => {
    it('returns owned task details', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1, title: 'Detail' });
      const res = await service.findOneForUser(1, 1);
      expect(res.title).toBe('Detail');
    });

    it('throws ForbiddenException when task belongs to another user', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 99 });
      await expect(service.findOneForUser(1, 1)).rejects.toThrow(ForbiddenException);
    });
  });
});
