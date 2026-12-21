import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { TaskSharesService } from './task-shares.service';

describe('TaskSharesService', () => {
  let service: TaskSharesService;
  let prisma: {
    task: { findUnique: jest.Mock; update: jest.Mock };
    user: { findUnique: jest.Mock };
    taskShare: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      task: { findUnique: jest.fn(), update: jest.fn() },
      user: { findUnique: jest.fn() },
      taskShare: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [TaskSharesService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = module.get<TaskSharesService>(TaskSharesService);
  });

  describe('inviteByEmail', () => {
    it('throws ForbiddenException when requester is not the task owner', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 99 });
      await expect(
        service.inviteByEmail(1, 'owner@its.ac.id', 1, {
          email: 'peer@its.ac.id',
          permission: 'VIEWER',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('throws BadRequestException when owner invites their own email', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1 });
      await expect(
        service.inviteByEmail(1, 'owner@its.ac.id', 1, {
          email: 'OWNER@its.ac.id',
          permission: 'VIEWER',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws ConflictException on duplicate active email invite', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1 });
      prisma.taskShare.findFirst.mockResolvedValue({ shareId: 5, revokedAt: null });

      await expect(
        service.inviteByEmail(1, 'owner@its.ac.id', 1, {
          email: 'peer@its.ac.id',
          permission: 'EDITOR',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('creates non-expiring EMAIL_INVITE and links invitedUserId if user exists', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1 });
      prisma.taskShare.findFirst.mockResolvedValue(null);
      prisma.user.findUnique.mockResolvedValue({ userId: 2, email: 'peer@its.ac.id' });
      prisma.taskShare.create.mockResolvedValue({
        shareId: 10,
        taskId: 1,
        shareType: 'EMAIL_INVITE',
        permission: 'EDITOR',
        invitedEmail: 'peer@its.ac.id',
        invitedUserId: 2,
        expiresAt: null,
      });

      const res = await service.inviteByEmail(1, 'owner@its.ac.id', 1, {
        email: 'Peer@ITS.ac.id',
        permission: 'EDITOR',
      });

      expect(res.expiresAt).toBeNull();
      expect(prisma.taskShare.create).toHaveBeenCalledWith({
        data: {
          taskId: 1,
          shareType: 'EMAIL_INVITE',
          permission: 'EDITOR',
          invitedEmail: 'peer@its.ac.id',
          invitedUserId: 2,
          expiresAt: null,
        },
      });
    });
  });

  describe('createAccessLink & lifecycle', () => {
    it('creates an ACCESS_LINK with unguessable token and 30-day expiration', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1 });
      prisma.taskShare.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
        shareId: 12,
        ...data,
      }));

      const res = await service.createAccessLink(1, 1, { permission: 'VIEWER' });

      expect(typeof res.shareToken).toBe('string');
      expect(res.shareToken!.length).toBeGreaterThanOrEqual(20);
      expect(res.expiresAt).toBeInstanceOf(Date);
      const diffDays = (res.expiresAt!.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
      expect(diffDays).toBeGreaterThan(29);
      expect(diffDays).toBeLessThanOrEqual(30.1);
    });

    it('regenerates token and resets 30-day expiration', async () => {
      prisma.taskShare.findUnique.mockResolvedValue({
        shareId: 12,
        shareType: 'ACCESS_LINK',
        shareToken: 'old-token',
        task: { userId: 1 },
      });
      prisma.taskShare.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
        shareId: 12,
        ...data,
      }));

      const res = await service.regenerateLink(1, 12);
      expect(res.shareToken).not.toBe('old-token');
      expect(res.revokedAt).toBeNull();
    });

    it('extends link expiration by 30 days', async () => {
      const currentExp = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
      prisma.taskShare.findUnique.mockResolvedValue({
        shareId: 12,
        shareType: 'ACCESS_LINK',
        expiresAt: currentExp,
        task: { userId: 1 },
      });
      prisma.taskShare.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
        shareId: 12,
        ...data,
      }));

      const res = await service.extendLink(1, 12);
      expect(res.expiresAt!.getTime()).toBeGreaterThan(currentExp.getTime() + 29 * 24 * 60 * 60 * 1000);
    });
  });

  describe('access & editing via shareToken', () => {
    it('throws NotFoundException for unknown token', async () => {
      prisma.taskShare.findUnique.mockResolvedValue(null);
      await expect(service.getSharedByToken('missing')).rejects.toThrow(NotFoundException);
    });

    it('throws ForbiddenException when link is revoked or expired', async () => {
      prisma.taskShare.findUnique.mockResolvedValue({
        shareId: 12,
        shareType: 'ACCESS_LINK',
        revokedAt: new Date(),
        expiresAt: new Date(Date.now() + 10_000),
        task: { taskId: 1 },
      });
      await expect(service.getSharedByToken('revoked')).rejects.toThrow(ForbiddenException);

      prisma.taskShare.findUnique.mockResolvedValue({
        shareId: 12,
        shareType: 'ACCESS_LINK',
        revokedAt: null,
        expiresAt: new Date(Date.now() - 10_000),
        task: { taskId: 1 },
      });
      await expect(service.getSharedByToken('expired')).rejects.toThrow(ForbiddenException);
    });

    it('blocks VIEWER from updating shared task via token', async () => {
      prisma.taskShare.findUnique.mockResolvedValue({
        shareId: 12,
        shareType: 'ACCESS_LINK',
        permission: 'VIEWER',
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
        task: { taskId: 1, isCompleted: false, isSubmitted: false },
      });

      await expect(
        service.updateSharedByToken('valid-viewer', { title: 'Hacked' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('allows EDITOR to update original shared task via token', async () => {
      prisma.taskShare.findUnique.mockResolvedValue({
        shareId: 12,
        taskId: 1,
        shareType: 'ACCESS_LINK',
        permission: 'EDITOR',
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
        task: { taskId: 1, isCompleted: false, isSubmitted: false },
      });
      prisma.task.update.mockResolvedValue({ taskId: 1, title: 'Updated by Editor' });

      const res = await service.updateSharedByToken('valid-editor', { title: 'Updated by Editor' });
      expect(res.title).toBe('Updated by Editor');
    });
  });

  describe('list, revoke & shared-with-me', () => {
    it('lists shares for an owned task', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1 });
      prisma.taskShare.findMany.mockResolvedValue([{ shareId: 1 }]);
      await expect(service.listSharesForTask(1, 1)).resolves.toHaveLength(1);
    });

    it('revokes an owned share', async () => {
      prisma.taskShare.findUnique.mockResolvedValue({ shareId: 1, task: { userId: 1 } });
      prisma.taskShare.update.mockResolvedValue({});
      await service.revokeShare(1, 1);
      expect(prisma.taskShare.update).toHaveBeenCalledWith({
        where: { shareId: 1 },
        data: { revokedAt: expect.any(Date) },
      });
    });

    it('lists tasks shared with the user via email', async () => {
      prisma.taskShare.findMany.mockResolvedValue([
        { shareId: 2, permission: 'VIEWER', task: { taskId: 10, title: 'Group Task' } },
      ]);
      const res = await service.listSharedWithMe(2, 'peer@its.ac.id');
      expect(res).toHaveLength(1);
      expect(res[0].permission).toBe('VIEWER');
    });
  });
});
