import { Injectable, NotFoundException } from '@nestjs/common';
import { Subtask } from '@prisma/client';
import { TaskAccessService } from '../common/auth/task-access.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSubtaskDto, UpdateSubtaskDto } from './dto/subtask.dto';

@Injectable()
export class SubtasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly taskAccess: TaskAccessService,
  ) {}

  async create(userId: number, taskId: number, dto: CreateSubtaskDto): Promise<Subtask> {
    await this.taskAccess.assertAccess(userId, taskId, 'EDITOR');

    return this.prisma.subtask.create({
      data: {
        taskId,
        title: dto.title.trim(),
      },
    });
  }

  async update(userId: number, subtaskId: number, dto: UpdateSubtaskDto): Promise<Subtask> {
    const existing = await this.prisma.subtask.findUnique({
      where: { subtaskId },
    });
    if (!existing) {
      throw new NotFoundException('Subtask not found');
    }
    await this.taskAccess.assertAccess(userId, existing.taskId, 'EDITOR');

    return this.prisma.subtask.update({
      where: { subtaskId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.isCompleted !== undefined ? { isCompleted: dto.isCompleted } : {}),
      },
    });
  }

  async remove(userId: number, subtaskId: number): Promise<void> {
    const existing = await this.prisma.subtask.findUnique({
      where: { subtaskId },
    });
    if (!existing) {
      throw new NotFoundException('Subtask not found');
    }
    await this.taskAccess.assertAccess(userId, existing.taskId, 'EDITOR');

    await this.prisma.subtask.delete({ where: { subtaskId } });
  }
}
