import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { TaskAccessService } from '../common/auth/task-access.service';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { InviteByEmailDto, UpdateShareRoleDto } from './dto/task-share.dto';

@Injectable()
export class TaskSharesService {
  private readonly logger = new Logger(TaskSharesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly taskAccess: TaskAccessService,
    private readonly mail: MailService,
  ) {}

  async listForTask(ownerId: number, taskId: number) {
    await this.taskAccess.assertAccess(ownerId, taskId, 'OWNER');

    return this.prisma.taskShare.findMany({
      where: {
        taskId,
        status: { in: ['PENDING', 'ACCEPTED', 'DECLINED'] },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        shareId: true,
        taskId: true,
        permission: true,
        status: true,
        respondedAt: true,
        createdAt: true,
        invitedUser: {
          select: {
            userId: true,
            name: true,
            email: true,
          },
        },
      },
    });
  }

  async inviteByEmail(ownerId: number, taskId: number, dto: InviteByEmailDto) {
    const { task } = await this.taskAccess.assertAccess(ownerId, taskId, 'OWNER');
    const normalizedEmail = dto.email.trim().toLowerCase();

    const [owner, invitedUser] = await Promise.all([
      this.prisma.user.findUnique({
        where: { userId: ownerId },
        select: { userId: true, name: true },
      }),
      this.prisma.user.findUnique({
        where: { email: normalizedEmail },
        select: { userId: true, name: true, email: true },
      }),
    ]);

    if (!invitedUser) {
      throw new BadRequestException(
        'No registered Tududu account found for that email address.',
      );
    }

    if (invitedUser.userId === ownerId) {
      throw new BadRequestException('You cannot invite yourself to your own task.');
    }

    const existing = await this.prisma.taskShare.findUnique({
      where: {
        taskId_invitedUserId: {
          taskId,
          invitedUserId: invitedUser.userId,
        },
      },
    });

    if (existing?.status === 'PENDING') {
      throw new ConflictException('An invitation is already pending for this user.');
    }
    if (existing?.status === 'ACCEPTED') {
      throw new ConflictException('This user already has access to this task.');
    }

    const share = await this.prisma.taskShare.upsert({
      where: {
        taskId_invitedUserId: {
          taskId,
          invitedUserId: invitedUser.userId,
        },
      },
      update: {
        permission: dto.permission,
        status: 'PENDING',
        invitedByUserId: ownerId,
        respondedAt: null,
        revokedAt: null,
      },
      create: {
        taskId,
        permission: dto.permission,
        status: 'PENDING',
        invitedByUserId: ownerId,
        invitedUserId: invitedUser.userId,
      },
      select: {
        shareId: true,
        taskId: true,
        permission: true,
        status: true,
        respondedAt: true,
        createdAt: true,
        invitedUser: {
          select: {
            userId: true,
            name: true,
            email: true,
          },
        },
      },
    });

    try {
      await this.mail.sendShareInvitationEmail({
        toEmail: invitedUser.email,
        recipientName: invitedUser.name,
        inviterName: owner?.name ?? 'A Tududu user',
        taskTitle: task.title,
        role: dto.permission,
      });
    } catch (err) {
      this.logger.error(
        `Failed to send invitation email to ${invitedUser.email}`,
        err instanceof Error ? err.stack : String(err),
      );
    }

    return share;
  }

  async listSharedWithMe(userId: number) {
    const [acceptedRows, pendingRows] = await Promise.all([
      this.prisma.taskShare.findMany({
        where: {
          invitedUserId: userId,
          status: 'ACCEPTED',
          revokedAt: null,
        },
        orderBy: { updatedAt: 'desc' },
        select: {
          shareId: true,
          permission: true,
          respondedAt: true,
          createdAt: true,
          task: {
            select: {
              taskId: true,
              userId: true,
              title: true,
              description: true,
              deadline: true,
              deadlineTime: true,
              isCompleted: true,
              completedAt: true,
              isSubmitted: true,
              submittedAt: true,
              createdAt: true,
              updatedAt: true,
              user: { select: { userId: true, name: true } },
              subtasks: { orderBy: { createdAt: 'asc' } },
              attachments: { orderBy: { uploadedAt: 'asc' } },
              workingPlans: { orderBy: { plannedDate: 'asc' } },
            },
          },
        },
      }),
      this.prisma.taskShare.findMany({
        where: {
          invitedUserId: userId,
          status: 'PENDING',
          revokedAt: null,
        },
        orderBy: { createdAt: 'desc' },
        select: {
          shareId: true,
          createdAt: true,
          task: { select: { title: true } },
          invitedByUser: { select: { name: true } },
        },
      }),
    ]);

    return {
      accepted: acceptedRows.map((row) => ({
        shareId: row.shareId,
        permission: row.permission,
        respondedAt: row.respondedAt,
        createdAt: row.createdAt,
        ownerName: row.task.user.name,
        task: {
          ...row.task,
          categoryId: null,
          category: null,
          currentUserRole: row.permission,
        },
      })),
      pending: pendingRows.map((row) => ({
        shareId: row.shareId,
        taskTitle: row.task.title,
        senderName: row.invitedByUser.name,
        createdAt: row.createdAt,
      })),
    };
  }

  async respondToInvitation(userId: number, shareId: number, accept: boolean) {
    const share = await this.prisma.taskShare.findUnique({
      where: { shareId },
      include: {
        task: {
          select: {
            taskId: true,
            title: true,
            user: { select: { name: true, email: true } },
          },
        },
        invitedUser: {
          select: { userId: true, name: true },
        },
      },
    });

    if (!share) {
      throw new NotFoundException('Invitation not found');
    }
    if (share.invitedUserId !== userId) {
      throw new ForbiddenException('You can only respond to your own invitations');
    }
    if (share.status !== 'PENDING' || share.revokedAt !== null) {
      throw new BadRequestException('This invitation is no longer pending');
    }

    const updated = await this.prisma.taskShare.update({
      where: { shareId },
      data: {
        status: accept ? 'ACCEPTED' : 'DECLINED',
        respondedAt: new Date(),
      },
      select: {
        shareId: true,
        taskId: true,
        permission: true,
        status: true,
        respondedAt: true,
      },
    });

    try {
      await this.mail.sendShareResponseEmail({
        toEmail: share.task.user.email,
        ownerName: share.task.user.name,
        collaboratorName: share.invitedUser.name,
        taskTitle: share.task.title,
        accepted: accept,
      });
    } catch (err) {
      this.logger.error(
        `Failed to send share response email to ${share.task.user.email}`,
        err instanceof Error ? err.stack : String(err),
      );
    }

    return updated;
  }

  async updateRole(ownerId: number, shareId: number, dto: UpdateShareRoleDto) {
    const share = await this.prisma.taskShare.findUnique({ where: { shareId } });
    if (!share) {
      throw new NotFoundException('Task share not found');
    }

    await this.taskAccess.assertAccess(ownerId, share.taskId, 'OWNER');

    if (share.status !== 'PENDING' && share.status !== 'ACCEPTED') {
      throw new BadRequestException('Cannot change role on a declined or revoked share');
    }

    return this.prisma.taskShare.update({
      where: { shareId },
      data: { permission: dto.permission },
      select: {
        shareId: true,
        taskId: true,
        permission: true,
        status: true,
        respondedAt: true,
        createdAt: true,
        invitedUser: {
          select: {
            userId: true,
            name: true,
            email: true,
          },
        },
      },
    });
  }

  async revoke(ownerId: number, shareId: number): Promise<void> {
    const share = await this.prisma.taskShare.findUnique({ where: { shareId } });
    if (!share) {
      throw new NotFoundException('Task share not found');
    }

    await this.taskAccess.assertAccess(ownerId, share.taskId, 'OWNER');

    await this.prisma.taskShare.update({
      where: { shareId },
      data: {
        status: 'REVOKED',
        revokedAt: new Date(),
      },
    });
  }
}
