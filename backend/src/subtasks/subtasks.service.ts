import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Subtask } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSubtaskDto, UpdateSubtaskDto } from './dto/subtask.dto';

@Injectable()
export class SubtasksService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: number, taskId: number, dto: CreateSubtaskDto): Promise<Subtask> {
    const task = await this.prisma.task.findUnique({ where: { taskId } });
    if (!task) {
      throw new NotFoundException('Task not found');
    }
    if (task.userId !== userId) {
      throw new ForbiddenException('You do not have access to this task');
    }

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
      include: { task: { select: { userId: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Subtask not found');
    }
    if (existing.task.userId !== userId) {
      throw new ForbiddenException('You do not have access to this subtask');
    }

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
      include: { task: { select: { userId: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Subtask not found');
    }
    if (existing.task.userId !== userId) {
      throw new ForbiddenException('You do not have access to this subtask');
    }

    await this.prisma.subtask.delete({ where: { subtaskId } });
  }
}
