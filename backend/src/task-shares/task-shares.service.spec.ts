import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { TaskAccessService } from '../common/auth/task-access.service';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { TaskSharesService } from './task-shares.service';

describe('TaskSharesService', () => {
  let service: TaskSharesService;
  let prisma: {
    task: { findUnique: jest.Mock };
    user: { findUnique: jest.Mock };
    taskShare: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      upsert: jest.Mock;
      update: jest.Mock;
    };
  };
  let mail: {
    sendShareInvitationEmail: jest.Mock;
    sendShareResponseEmail: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      task: { findUnique: jest.fn() },
      user: { findUnique: jest.fn() },
      taskShare: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        upsert: jest.fn(),
        update: jest.fn(),
      },
    };
    mail = {
      sendShareInvitationEmail: jest.fn().mockResolvedValue(undefined),
      sendShareResponseEmail: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TaskSharesService,
        TaskAccessService,
        { provide: PrismaService, useValue: prisma },
        { provide: MailService, useValue: mail },
      ],
    }).compile();

    service = module.get<TaskSharesService>(TaskSharesService);
  });

  describe('inviteByEmail', () => {
    it('rejects inviting an unregistered email address', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1, title: 'Homework' });
      prisma.user.findUnique
        .mockResolvedValueOnce({ userId: 1, name: 'Owner' })
        .mockResolvedValueOnce(null);

      await expect(
        service.inviteByEmail(1, 1, { email: 'ghost@its.ac.id', permission: 'VIEWER' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects self-invitation', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1, title: 'Homework' });
      prisma.user.findUnique
        .mockResolvedValueOnce({ userId: 1, name: 'Owner' })
        .mockResolvedValueOnce({ userId: 1, name: 'Owner', email: 'owner@its.ac.id' });

      await expect(
        service.inviteByEmail(1, 1, { email: 'owner@its.ac.id', permission: 'VIEWER' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('prevents duplicate pending or accepted invitations', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1, title: 'Homework' });
      prisma.user.findUnique
        .mockResolvedValueOnce({ userId: 1, name: 'Owner' })
        .mockResolvedValueOnce({ userId: 2, name: 'Peer', email: 'peer@its.ac.id' });
      prisma.taskShare.findUnique.mockResolvedValue({ shareId: 9, status: 'PENDING' });

      await expect(
        service.inviteByEmail(1, 1, { email: 'peer@its.ac.id', permission: 'EDITOR' }),
      ).rejects.toThrow(ConflictException);
    });

    it('creates a PENDING invitation for a registered user and sends email', async () => {
      prisma.task.findUnique.mockResolvedValue({ taskId: 1, userId: 1, title: 'Homework' });
      prisma.user.findUnique
        .mockResolvedValueOnce({ userId: 1, name: 'Owner' })
        .mockResolvedValueOnce({ userId: 2, name: 'Peer', email: 'peer@its.ac.id' });
      prisma.taskShare.findUnique.mockResolvedValue(null);
      prisma.taskShare.upsert.mockResolvedValue({
        shareId: 10,
        taskId: 1,
        permission: 'EDITOR',
        status: 'PENDING',
        respondedAt: null,
        createdAt: new Date(),
        invitedUser: { userId: 2, name: 'Peer', email: 'peer@its.ac.id' },
      });

      const res = await service.inviteByEmail(1, 1, {
        email: 'Peer@ITS.ac.id',
        permission: 'EDITOR',
      });

      expect(res.status).toBe('PENDING');
      expect(mail.sendShareInvitationEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          toEmail: 'peer@its.ac.id',
          taskTitle: 'Homework',
          role: 'EDITOR',
        }),
      );
    });
  });

  describe('respondToInvitation', () => {
    it('rejects response by another user', async () => {
      prisma.taskShare.findUnique.mockResolvedValue({
        shareId: 5,
        invitedUserId: 2,
        status: 'PENDING',
        revokedAt: null,
        task: { taskId: 1, title: 'HW', user: { name: 'Owner', email: 'o@its.ac.id' } },
        invitedUser: { userId: 2, name: 'Peer' },
      });

      await expect(service.respondToInvitation(99, 5, true)).rejects.toThrow(ForbiddenException);
    });

    it('accepts a pending invitation and notifies owner', async () => {
      prisma.taskShare.findUnique.mockResolvedValue({
        shareId: 5,
        invitedUserId: 2,
        status: 'PENDING',
        revokedAt: null,
        task: { taskId: 1, title: 'HW', user: { name: 'Owner', email: 'o@its.ac.id' } },
        invitedUser: { userId: 2, name: 'Peer' },
      });
      prisma.taskShare.update.mockResolvedValue({
        shareId: 5,
        taskId: 1,
        permission: 'VIEWER',
        status: 'ACCEPTED',
        respondedAt: new Date(),
      });

      const res = await service.respondToInvitation(2, 5, true);
      expect(res.status).toBe('ACCEPTED');
      expect(mail.sendShareResponseEmail).toHaveBeenCalledWith(
        expect.objectContaining({ accepted: true, toEmail: 'o@its.ac.id' }),
      );
    });
  });

  describe('listSharedWithMe', () => {
    it('returns accepted tasks without category and pending requests with only title & sender', async () => {
      prisma.taskShare.findMany
        .mockResolvedValueOnce([
          {
            shareId: 1,
            permission: 'EDITOR',
            respondedAt: new Date(),
            createdAt: new Date(),
            task: {
              taskId: 10,
              userId: 1,
              title: 'Shared HW',
              description: 'Secret',
              deadline: null,
              deadlineTime: null,
              isCompleted: false,
              completedAt: null,
              isSubmitted: false,
              submittedAt: null,
              createdAt: new Date(),
              updatedAt: new Date(),
              user: { userId: 1, name: 'Owner' },
              subtasks: [],
              attachments: [],
              workingPlans: [],
            },
          },
        ])
        .mockResolvedValueOnce([
          {
            shareId: 2,
            createdAt: new Date(),
            task: { title: 'Pending HW' },
            invitedByUser: { name: 'Owner' },
          },
        ]);

      const res = await service.listSharedWithMe(2);
      expect(res.accepted).toHaveLength(1);
      expect(res.accepted[0].task.categoryId).toBeNull();
      expect(res.accepted[0].task.category).toBeNull();
      expect(res.pending).toEqual([
        expect.objectContaining({ shareId: 2, taskTitle: 'Pending HW', senderName: 'Owner' }),
      ]);
      expect((res.pending[0] as Record<string, unknown>).description).toBeUndefined();
    });
  });
});
