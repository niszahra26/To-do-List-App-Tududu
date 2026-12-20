import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Task } from '@prisma/client';
import { TaskAccessService } from '../common/auth/task-access.service';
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
    private readonly taskAccess: TaskAccessService,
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

  async findOneForUser(userId: number, taskId: number) {
    const { role } = await this.taskAccess.assertAccess(userId, taskId, 'VIEWER');
    const task = await this.prisma.task.findUnique({
      where: { taskId },
      include: {
        category: role === 'OWNER',
        user: { select: { userId: true, name: true } },
        subtasks: { orderBy: { createdAt: 'asc' } },
        attachments: { orderBy: { uploadedAt: 'asc' } },
        workingPlans: { orderBy: { plannedDate: 'asc' } },
      },
    });
    if (!task) {
      throw new NotFoundException('Task not found');
    }
    return {
      ...task,
      ...(role !== 'OWNER' ? { categoryId: null, category: null } : {}),
      currentUserRole: role,
    };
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

  async update(userId: number, taskId: number, dto: UpdateTaskDto) {
    const { task: existing, role } = await this.taskAccess.assertAccess(
      userId,
      taskId,
      'EDITOR',
    );

    if (
      dto.expectedUpdatedAt &&
      new Date(dto.expectedUpdatedAt).getTime() !== existing.updatedAt.getTime()
    ) {
      throw new ConflictException(
        'This task was updated by another collaborator. Please refresh and try again.',
      );
    }

    if (role === 'OWNER' && dto.categoryId !== undefined && dto.categoryId !== null) {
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

    const effectiveDto: UpdateTaskDto = {
      ...dto,
      ...(dto.deadline === null ? { deadlineTime: null } : {}),
      // Collaborators do not see or modify the owner's category
      ...(role !== 'OWNER' ? { categoryId: undefined } : {}),
    };
    delete effectiveDto.expectedUpdatedAt;

    const data = buildTaskUpdateData(existing, effectiveDto);

    const updated = await this.prisma.task.update({
      where: { taskId },
      data,
      include: {
        category: role === 'OWNER',
        user: { select: { userId: true, name: true } },
        subtasks: { orderBy: { createdAt: 'asc' } },
        attachments: { orderBy: { uploadedAt: 'asc' } },
        workingPlans: { orderBy: { plannedDate: 'asc' } },
      },
    });

    return {
      ...updated,
      ...(role !== 'OWNER' ? { categoryId: null, category: null } : {}),
      currentUserRole: role,
    };
  }

  async remove(userId: number, taskId: number): Promise<void> {
    await this.taskAccess.assertAccess(userId, taskId, 'OWNER');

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
