import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Task } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export type EffectiveTaskRole = 'OWNER' | 'EDITOR' | 'VIEWER';

@Injectable()
export class TaskAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async assertAccess(
    userId: number,
    taskId: number,
    minimumRole: EffectiveTaskRole,
  ): Promise<{ task: Task; role: EffectiveTaskRole }> {
    const task = await this.prisma.task.findUnique({ where: { taskId } });
    if (!task) {
      throw new NotFoundException('Task not found');
    }

    if (task.userId === userId) {
      return { task, role: 'OWNER' };
    }

    if (minimumRole === 'OWNER') {
      throw new ForbiddenException('Only the task owner can perform this action');
    }

    const share = await this.prisma.taskShare.findUnique({
      where: {
        taskId_invitedUserId: {
          taskId,
          invitedUserId: userId,
        },
      },
    });

    if (!share || share.status !== 'ACCEPTED' || share.revokedAt !== null) {
      throw new ForbiddenException('You do not have access to this task');
    }

    const role: EffectiveTaskRole = share.permission === 'EDITOR' ? 'EDITOR' : 'VIEWER';
    if (minimumRole === 'EDITOR' && role !== 'EDITOR') {
      throw new ForbiddenException('Editor permission is required to modify this task');
    }

    return { task, role };
  }
}
