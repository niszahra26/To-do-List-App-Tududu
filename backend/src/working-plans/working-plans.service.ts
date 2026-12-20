import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, WorkingPlan } from '@prisma/client';
import { parseDateOnly } from '../common/utils/date.util';
import { PrismaService } from '../prisma/prisma.service';
import { CreateWorkingPlanDto, UpdateWorkingPlanDto } from './dto/working-plan.dto';

export interface WorkingPlanDateQuery {
  from?: string;
  to?: string;
}

@Injectable()
export class WorkingPlansService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllForUser(userId: number, query: WorkingPlanDateQuery = {}): Promise<WorkingPlan[]> {
    const where: Prisma.WorkingPlanWhereInput = {
      task: { userId },
    };

    if (query.from || query.to) {
      where.plannedDate = {
        ...(query.from ? { gte: parseDateOnly(query.from) } : {}),
        ...(query.to ? { lte: parseDateOnly(query.to) } : {}),
      };
    }

    return this.prisma.workingPlan.findMany({
      where,
      include: {
        task: {
          include: { category: true },
        },
        subtask: true,
      },
      orderBy: [{ plannedDate: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async create(userId: number, dto: CreateWorkingPlanDto): Promise<WorkingPlan> {
    const task = await this.prisma.task.findUnique({ where: { taskId: dto.taskId } });
    if (!task) {
      throw new NotFoundException('Task not found');
    }
    if (task.userId !== userId) {
      throw new ForbiddenException('You do not have access to this task');
    }

    const subtaskId = dto.subtaskId ?? null;
    if (subtaskId !== null) {
      const subtask = await this.prisma.subtask.findUnique({ where: { subtaskId } });
      if (!subtask) {
        throw new NotFoundException('Subtask not found');
      }
      if (subtask.taskId !== dto.taskId) {
        throw new BadRequestException('Subtask does not belong to the specified task');
      }
    }

    const startDate = parseDateOnly(dto.plannedDate);
    if (!dto.endDate) {
      const duplicate = await this.prisma.workingPlan.findFirst({
        where: { taskId: dto.taskId, subtaskId, plannedDate: startDate },
      });
      if (duplicate) {
        throw new ConflictException('A working plan already exists for this date');
      }

      return this.prisma.workingPlan.create({
        data: {
          taskId: dto.taskId,
          subtaskId,
          plannedDate: startDate,
        },
        include: {
          task: { include: { category: true } },
          subtask: true,
        },
      });
    }

    const endDate = parseDateOnly(dto.endDate);
    if (endDate.getTime() < startDate.getTime()) {
      throw new BadRequestException('End working day must be on or after start working day');
    }

    const dates: Date[] = [];
    for (let t = startDate.getTime(); t <= endDate.getTime(); t += 24 * 60 * 60 * 1000) {
      dates.push(new Date(t));
    }

    let lastCreated: WorkingPlan | null = null;
    for (const date of dates) {
      const exists = await this.prisma.workingPlan.findFirst({
        where: { taskId: dto.taskId, subtaskId, plannedDate: date },
      });
      if (!exists) {
        lastCreated = await this.prisma.workingPlan.create({
          data: { taskId: dto.taskId, subtaskId, plannedDate: date },
          include: {
            task: { include: { category: true } },
            subtask: true,
          },
        });
      }
    }

    if (!lastCreated) {
      throw new ConflictException('Working plans already exist for the selected date range');
    }
    return lastCreated;
  }

  async update(userId: number, planId: number, dto: UpdateWorkingPlanDto): Promise<WorkingPlan> {
    const existing = await this.prisma.workingPlan.findUnique({
      where: { planId },
      include: { task: { select: { userId: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Working plan not found');
    }
    if (existing.task.userId !== userId) {
      throw new ForbiddenException('You do not have access to this working plan');
    }

    const plannedDate = parseDateOnly(dto.plannedDate);
    const duplicate = await this.prisma.workingPlan.findFirst({
      where: {
        taskId: existing.taskId,
        subtaskId: existing.subtaskId,
        plannedDate,
        NOT: { planId },
      },
    });
    if (duplicate) {
      throw new ConflictException('A working plan already exists for this date');
    }

    return this.prisma.workingPlan.update({
      where: { planId },
      data: { plannedDate },
      include: {
        task: { include: { category: true } },
        subtask: true,
      },
    });
  }

  async remove(userId: number, planId: number): Promise<void> {
    const existing = await this.prisma.workingPlan.findUnique({
      where: { planId },
      include: { task: { select: { userId: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Working plan not found');
    }
    if (existing.task.userId !== userId) {
      throw new ForbiddenException('You do not have access to this working plan');
    }

    await this.prisma.workingPlan.delete({ where: { planId } });
  }
}
