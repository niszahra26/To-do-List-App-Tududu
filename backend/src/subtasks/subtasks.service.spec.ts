import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { TaskAccessService } from '../common/auth/task-access.service';
import { PrismaService } from '../prisma/prisma.service';
import { SubtasksService } from './subtasks.service';

describe('SubtasksService', () => {
  let service: SubtasksService;
  let prisma: {
    task: { findUnique: jest.Mock };
    taskShare: { findUnique: jest.Mock };
    subtask: { findUnique: jest.Mock; create: jest.Mock; update: jest.Mock; delete: jest.Mock };
  };

  beforeEach(async () => {
    prisma = {
      task: { findUnique: jest.fn() },
      taskShare: { findUnique: jest.fn().mockResolvedValue(null) },
      subtask: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SubtasksService,
        TaskAccessService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<SubtasksService>(SubtasksService);
  });

  describe('create', () => {
    it('throws ForbiddenException when parent task belongs to another user', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 99 });
      await expect(service.create(1, 1, { title: 'Step 1' })).rejects.toThrow(ForbiddenException);
    });

    it('creates subtask under owned task', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1 });
      prisma.subtask.create.mockResolvedValue({ subtaskId: 10, taskId: 1, title: 'Step 1', isCompleted: false });

      const result = await service.create(1, 1, { title: '  Step 1 ' });
      expect(result.title).toBe('Step 1');
    });
  });

  describe('update', () => {
    it('updates subtask completion without touching parent task', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1 });
      prisma.subtask.findUnique.mockResolvedValue({
        subtaskId: 10,
        taskId: 1,
        task: { userId: 1 },
      });
      prisma.subtask.update.mockResolvedValue({ subtaskId: 10, isCompleted: true });

      const result = await service.update(1, 10, { isCompleted: true });
      expect(result.isCompleted).toBe(true);
    });

    it('throws NotFoundException when subtask does not exist', async () => {
      prisma.subtask.findUnique.mockResolvedValue(null);
      await expect(service.update(1, 404, { isCompleted: true })).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('deletes owned subtask', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1 });
      prisma.subtask.findUnique.mockResolvedValue({
        subtaskId: 10,
        taskId: 1,
        task: { userId: 1 },
      });
      prisma.subtask.delete.mockResolvedValue({});

      await service.remove(1, 10);
      expect(prisma.subtask.delete).toHaveBeenCalledWith({ where: { subtaskId: 10 } });
    });
  });
});
