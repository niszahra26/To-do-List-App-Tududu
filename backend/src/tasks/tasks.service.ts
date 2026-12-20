import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Task } from '@prisma/client';
import { LocalStorageService } from '../common/storage/local-storage.service';
import { parseDateOnly } from '../common/utils/date.util';
import { buildTaskUpdateData } from '../common/utils/task-update.util';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTaskDto, UpdateTaskDto } from './dto/task.dto';

export interface TaskFilterQuery {
  category?: string;
  search?: string;
}

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: LocalStorageService,
  ) {}

  async findAllForUser(userId: number, query: TaskFilterQuery = {}): Promise<Task[]> {
    const where: Prisma.TaskWhereInput = { userId };

    if (query.category === 'uncategorized') {
      where.categoryId = null;
    } else if (query.category === 'done') {
      where.isCompleted = true;
    } else if (query.category && /^\d+$/.test(query.category)) {
      where.categoryId = Number(query.category);
    }

    const search = query.search?.trim();
    if (search) {
      where.OR = [{ title: { contains: search } }, { description: { contains: search } }];
    }

    return this.prisma.task.findMany({
      where,
      include: {
        category: true,
        subtasks: { orderBy: { createdAt: 'asc' } },
        attachments: { orderBy: { uploadedAt: 'asc' } },
        workingPlans: { orderBy: { plannedDate: 'asc' } },
      },
      orderBy: [{ isCompleted: 'asc' }, { deadline: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async findOneForUser(userId: number, taskId: number): Promise<Task> {
    const task = await this.prisma.task.findUnique({
      where: { taskId },
      include: {
        category: true,
        subtasks: { orderBy: { createdAt: 'asc' } },
        attachments: { orderBy: { uploadedAt: 'asc' } },
        workingPlans: { orderBy: { plannedDate: 'asc' } },
      },
    });
    if (!task) {
      throw new NotFoundException('Task not found');
    }
    if (task.userId !== userId) {
      throw new ForbiddenException('You do not have access to this task');
    }
    return task;
  }

  async create(userId: number, dto: CreateTaskDto): Promise<Task> {
    if (dto.categoryId !== undefined && dto.categoryId !== null) {
      await this.assertCategoryOwnership(userId, dto.categoryId);
    }

    const hasDeadline = Boolean(dto.deadline);
    const hasDeadlineTime = Boolean(dto.deadlineTime);
    if (hasDeadline !== hasDeadlineTime) {
      throw new BadRequestException('Both deadline date and deadline time must be provided together');
    }

    return this.prisma.task.create({
      data: {
        userId,
        categoryId: dto.categoryId ?? null,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        deadline: dto.deadline ? parseDateOnly(dto.deadline) : null,
        deadlineTime: dto.deadline ? (dto.deadlineTime ?? null) : null,
      },
      include: {
        category: true,
        subtasks: true,
        attachments: true,
        workingPlans: true,
      },
    });
  }

  async update(userId: number, taskId: number, dto: UpdateTaskDto): Promise<Task> {
    const existing = await this.prisma.task.findUnique({ where: { taskId } });
    if (!existing) {
      throw new NotFoundException('Task not found');
    }
    if (existing.userId !== userId) {
      const editorShare = await this.prisma.taskShare?.findFirst({
        where: {
          taskId,
          shareType: 'EMAIL_INVITE',
          permission: 'EDITOR',
          revokedAt: null,
          invitedUserId: userId,
        },
      });
      if (!editorShare) {
        throw new ForbiddenException('You do not have access to this task');
      }
    }

    if (dto.categoryId !== undefined && dto.categoryId !== null) {
      await this.assertCategoryOwnership(userId, dto.categoryId);
    }

    const nextDeadline =
      dto.deadline !== undefined ? dto.deadline : existing.deadline ? existing.deadline.toISOString().slice(0, 10) : null;
    const nextDeadlineTime =
      dto.deadline === null
        ? null
        : dto.deadlineTime !== undefined
          ? dto.deadlineTime
          : existing.deadlineTime;

    if (Boolean(nextDeadline) !== Boolean(nextDeadlineTime)) {
      throw new BadRequestException('Both deadline date and deadline time must be provided together');
    }

    const data = buildTaskUpdateData(existing, {
      ...dto,
      ...(dto.deadline === null ? { deadlineTime: null } : {}),
    });

    return this.prisma.task.update({
      where: { taskId },
      data,
      include: {
        category: true,
        subtasks: { orderBy: { createdAt: 'asc' } },
        attachments: { orderBy: { uploadedAt: 'asc' } },
        workingPlans: { orderBy: { plannedDate: 'asc' } },
      },
    });
  }

  async remove(userId: number, taskId: number): Promise<void> {
    const existing = await this.prisma.task.findUnique({ where: { taskId } });
    if (!existing) {
      throw new NotFoundException('Task not found');
    }
    if (existing.userId !== userId) {
      const editorShare = await this.prisma.taskShare?.findFirst({
        where: {
          taskId,
          shareType: 'EMAIL_INVITE',
          permission: 'EDITOR',
          revokedAt: null,
          invitedUserId: userId,
        },
      });
      if (!editorShare) {
        throw new ForbiddenException('You do not have access to this task');
      }
    }

    const attachments = await this.prisma.attachment.findMany({
      where: { taskId },
      select: { filePath: true },
    });

    await this.prisma.task.delete({ where: { taskId } });
    await Promise.all(attachments.map((att) => this.storage.deleteFile(att.filePath)));
  }

  private async assertCategoryOwnership(userId: number, categoryId: number): Promise<void> {
    const category = await this.prisma.category.findUnique({ where: { categoryId } });
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    if (category.userId !== userId) {
      throw new ForbiddenException('You do not have access to this category');
    }
  }
}
