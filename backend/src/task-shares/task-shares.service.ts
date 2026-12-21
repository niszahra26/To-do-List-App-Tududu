import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Task, TaskShare, TaskSharePermission, TaskShareType } from '@prisma/client';
import { randomBytes } from 'crypto';
import { buildTaskUpdateData } from '../common/utils/task-update.util';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateAccessLinkDto,
  InviteByEmailDto,
  UpdateSharedTaskDto,
} from './dto/task-share.dto';

const ACCESS_LINK_TTL_MS = 30 * 24 * 60 * 60 * 1000;

@Injectable()
export class TaskSharesService {
  constructor(private readonly prisma: PrismaService) {}

  async listSharesForTask(userId: number, taskId: number): Promise<TaskShare[]> {
    await this.assertTaskOwner(userId, taskId);
    return this.prisma.taskShare.findMany({
      where: { taskId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async inviteByEmail(
    ownerId: number,
    ownerEmail: string,
    taskId: number,
    dto: InviteByEmailDto,
  ): Promise<TaskShare> {
    await this.assertTaskOwner(ownerId, taskId);

    const invitedEmail = dto.email.trim().toLowerCase();
    if (invitedEmail === ownerEmail.trim().toLowerCase()) {
      throw new BadRequestException('You cannot invite yourself');
    }

    const existing = await this.prisma.taskShare.findFirst({
      where: { taskId, invitedEmail },
    });

    if (dto.exclusive) {
      await this.prisma.taskShare.updateMany?.({
        where: { taskId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    const invitedUser = await this.prisma.user.findUnique({
      where: { email: invitedEmail },
      select: { userId: true },
    });

    if (existing) {
      if (!existing.revokedAt) {
        throw new ConflictException('User is already invited to this task');
      }
      return this.prisma.taskShare.update({
        where: { shareId: existing.shareId },
        data: {
          permission: dto.permission,
          invitedUserId: invitedUser?.userId ?? null,
          revokedAt: null,
        },
      });
    }

    return this.prisma.taskShare.create({
      data: {
        taskId,
        shareType: TaskShareType.EMAIL_INVITE,
        permission: dto.permission,
        invitedEmail,
        invitedUserId: invitedUser?.userId ?? null,
        expiresAt: null,
      },
    });
  }

  async createAccessLink(
    ownerId: number,
    taskId: number,
    dto: CreateAccessLinkDto,
  ): Promise<TaskShare> {
    await this.assertTaskOwner(ownerId, taskId);

    if (dto.exclusive) {
      await this.prisma.taskShare.updateMany?.({
        where: { taskId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    return this.prisma.taskShare.create({
      data: {
        taskId,
        shareType: TaskShareType.ACCESS_LINK,
        permission: dto.permission,
        shareToken: this.generateShareToken(),
        expiresAt: new Date(Date.now() + ACCESS_LINK_TTL_MS),
      },
    });
  }

  async regenerateLink(ownerId: number, shareId: number): Promise<TaskShare> {
    const share = await this.assertShareOwner(ownerId, shareId);
    if (share.shareType !== TaskShareType.ACCESS_LINK) {
      throw new BadRequestException('Only access links can be regenerated');
    }

    return this.prisma.taskShare.update({
      where: { shareId },
      data: {
        shareToken: this.generateShareToken(),
        expiresAt: new Date(Date.now() + ACCESS_LINK_TTL_MS),
        revokedAt: null,
      },
    });
  }

  async extendLink(ownerId: number, shareId: number): Promise<TaskShare> {
    const share = await this.assertShareOwner(ownerId, shareId);
    if (share.shareType !== TaskShareType.ACCESS_LINK) {
      throw new BadRequestException('Only access links can be extended');
    }

    const baseTime =
      share.expiresAt && share.expiresAt.getTime() > Date.now()
        ? share.expiresAt.getTime()
        : Date.now();

    return this.prisma.taskShare.update({
      where: { shareId },
      data: {
        expiresAt: new Date(baseTime + ACCESS_LINK_TTL_MS),
      },
    });
  }

  async revokeShare(ownerId: number, shareId: number): Promise<void> {
    await this.assertShareOwner(ownerId, shareId);
    await this.prisma.taskShare.update({
      where: { shareId },
      data: { revokedAt: new Date() },
    });
  }

  async listSharedWithMe(
    userId: number,
    userEmail: string,
  ): Promise<Array<{ shareId: number; permission: TaskSharePermission; task: Task }>> {
    const normalizedEmail = userEmail.trim().toLowerCase();
    const shares = await this.prisma.taskShare.findMany({
      where: {
        shareType: TaskShareType.EMAIL_INVITE,
        revokedAt: null,
        OR: [{ invitedUserId: userId }, { invitedEmail: normalizedEmail }],
      },
      include: {
        task: {
          include: {
            subtasks: { orderBy: { createdAt: 'asc' } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return shares.map((s) => ({
      shareId: s.shareId,
      permission: s.permission,
      task: s.task,
    }));
  }

  async getSharedByToken(
    token: string,
  ): Promise<{ permission: TaskSharePermission; expiresAt: Date | null; task: Task }> {
    const share = await this.resolveValidLink(token);
    return {
      permission: share.permission,
      expiresAt: share.expiresAt,
      task: share.task,
    };
  }

  async updateSharedByToken(token: string, dto: UpdateSharedTaskDto): Promise<Task> {
    const share = await this.resolveValidLink(token);
    if (share.permission !== TaskSharePermission.EDITOR) {
      throw new ForbiddenException('Viewer permission cannot modify this task');
    }

    const data = buildTaskUpdateData(share.task, dto);

    return this.prisma.task.update({
      where: { taskId: share.task.taskId },
      data,
      include: {
        subtasks: { orderBy: { createdAt: 'asc' } },
      },
    });
  }

  private async resolveValidLink(token: string): Promise<TaskShare & { task: Task }> {
    const share = await this.prisma.taskShare.findUnique({
      where: { shareToken: token },
      include: {
        task: {
          include: {
            subtasks: { orderBy: { createdAt: 'asc' } },
          },
        },
      },
    });

    if (!share || share.shareType !== TaskShareType.ACCESS_LINK) {
      throw new NotFoundException('Share link not found');
    }
    if (share.revokedAt) {
      throw new ForbiddenException('Share link has been revoked');
    }
    if (share.expiresAt && share.expiresAt.getTime() <= Date.now()) {
      throw new ForbiddenException('Share link has expired');
    }

    return share;
  }

  private async assertTaskOwner(userId: number, taskId: number): Promise<Task> {
    const task = await this.prisma.task.findUnique({ where: { taskId } });
    if (!task) {
      throw new NotFoundException('Task not found');
    }
    if (task.userId !== userId) {
      throw new ForbiddenException('Only the task owner can manage sharing');
    }
    return task;
  }

  private async assertShareOwner(
    userId: number,
    shareId: number,
  ): Promise<TaskShare & { task: { userId: number } }> {
    const share = await this.prisma.taskShare.findUnique({
      where: { shareId },
      include: { task: { select: { userId: true } } },
    });
    if (!share) {
      throw new NotFoundException('Share record not found');
    }
    if (share.task.userId !== userId) {
      throw new ForbiddenException('Only the task owner can manage sharing');
    }
    return share;
  }

  private generateShareToken(): string {
    return randomBytes(32).toString('base64url');
  }
}
