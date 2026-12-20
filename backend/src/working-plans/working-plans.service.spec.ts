import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { TaskAccessService } from '../common/auth/task-access.service';
import { PrismaService } from '../prisma/prisma.service';
import { WorkingPlansService } from './working-plans.service';

describe('WorkingPlansService', () => {
  let service: WorkingPlansService;
  let prisma: {
    task: { findUnique: jest.Mock };
    taskShare: { findUnique: jest.Mock };
    subtask: { findUnique: jest.Mock };
    workingPlan: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      task: { findUnique: jest.fn() },
      taskShare: { findUnique: jest.fn().mockResolvedValue(null) },
      subtask: { findUnique: jest.fn() },
      workingPlan: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WorkingPlansService,
        TaskAccessService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<WorkingPlansService>(WorkingPlansService);
  });

  describe('findAllForUser', () => {
    it('queries working plans owned by the user and applies date range filters', async () => {
      prisma.workingPlan.findMany.mockResolvedValue([]);

      await service.findAllForUser(5, { from: '2026-12-01', to: '2026-12-31' });

      expect(prisma.workingPlan.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            task: { userId: 5 },
            plannedDate: {
              gte: new Date('2026-12-01T00:00:00.000Z'),
              lte: new Date('2026-12-31T00:00:00.000Z'),
            },
          },
        }),
      );
    });
  });

  describe('create', () => {
    it('throws ForbiddenException when task belongs to another user', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 99 });

      await expect(
        service.create(5, { taskId: 1, plannedDate: '2026-12-22' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('throws BadRequestException when subtask does not belong to the given task', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 5 });
      prisma.subtask.findUnique.mockResolvedValue({ subtaskId: 10, taskId: 2 });

      await expect(
        service.create(5, { taskId: 1, subtaskId: 10, plannedDate: '2026-12-22' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws ConflictException when task already has a plan on the same date (including null subtaskId)', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 5 });
      prisma.workingPlan.findFirst.mockResolvedValue({ planId: 7 });

      await expect(
        service.create(5, { taskId: 1, plannedDate: '2026-12-22' }),
      ).rejects.toThrow(ConflictException);
    });

    it('creates a working plan for an owned task and optional subtask', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 5 });
      prisma.subtask.findUnique.mockResolvedValue({ subtaskId: 10, taskId: 1 });
      prisma.workingPlan.findFirst.mockResolvedValue(null);
      prisma.workingPlan.create.mockResolvedValue({
        planId: 1,
        taskId: 1,
        subtaskId: 10,
        plannedDate: new Date('2026-12-22T00:00:00.000Z'),
      });

      const result = await service.create(5, {
        taskId: 1,
        subtaskId: 10,
        plannedDate: '2026-12-22',
      });

      expect(result.planId).toBe(1);
      expect(prisma.workingPlan.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            taskId: 1,
            subtaskId: 10,
            plannedDate: new Date('2026-12-22T00:00:00.000Z'),
          },
        }),
      );
    });

    it('creates one working plan per day when endDate range is provided', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 5 });
      prisma.workingPlan.findFirst.mockResolvedValue(null);
      prisma.workingPlan.create.mockResolvedValue({ planId: 2, taskId: 1 });

      await service.create(5, {
        taskId: 1,
        plannedDate: '2026-12-22',
        endDate: '2026-12-24',
      });

      expect(prisma.workingPlan.create).toHaveBeenCalledTimes(3);
    });
  });

  describe('update', () => {
    it('throws NotFoundException when plan does not exist', async () => {
      prisma.workingPlan.findUnique.mockResolvedValue(null);
      await expect(service.update(5, 99, { plannedDate: '2026-12-23' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('updates plannedDate for owned working plan', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 5 });
      prisma.workingPlan.findUnique.mockResolvedValue({
        planId: 1,
        taskId: 1,
        subtaskId: null,
        task: { userId: 5 },
      });
      prisma.workingPlan.findFirst.mockResolvedValue(null);
      prisma.workingPlan.update.mockResolvedValue({
        planId: 1,
        plannedDate: new Date('2026-12-23T00:00:00.000Z'),
      });

      const result = await service.update(5, 1, { plannedDate: '2026-12-23' });
      expect(result.planId).toBe(1);
    });
  });

  describe('remove', () => {
    it('throws ForbiddenException when deleting another user working plan', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 99 });
      prisma.workingPlan.findUnique.mockResolvedValue({
        planId: 1,
        taskId: 1,
        task: { userId: 99 },
      });
      await expect(service.remove(5, 1)).rejects.toThrow(ForbiddenException);
    });

    it('deletes owned working plan', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 5 });
      prisma.workingPlan.findUnique.mockResolvedValue({
        planId: 1,
        taskId: 1,
        task: { userId: 5 },
      });
      prisma.workingPlan.delete.mockResolvedValue({});

      await service.remove(5, 1);
      expect(prisma.workingPlan.delete).toHaveBeenCalledWith({ where: { planId: 1 } });
    });
  });
});
