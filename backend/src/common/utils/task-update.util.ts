import { BadRequestException } from '@nestjs/common';
import { Prisma, Task } from '@prisma/client';
import { parseDateOnly } from './date.util';

export interface TaskMutableFields {
  title?: string;
  description?: string | null;
  deadline?: string | null;
  deadlineTime?: string | null;
  categoryId?: number | null;
  isCompleted?: boolean;
  isSubmitted?: boolean;
}

/**
 * Builds a Prisma update payload for Task while enforcing the invariant that
 * a task must be completed before it can be marked as submitted.
 */
export function buildTaskUpdateData(
  existing: Pick<Task, 'isCompleted' | 'isSubmitted'>,
  dto: TaskMutableFields,
): Prisma.TaskUncheckedUpdateInput {
  const nextIsCompleted = dto.isCompleted ?? existing.isCompleted;
  const nextIsSubmitted =
    dto.isCompleted === false ? false : (dto.isSubmitted ?? existing.isSubmitted);

  if (nextIsSubmitted && !nextIsCompleted) {
    throw new BadRequestException('Task must be completed before it can be marked as submitted');
  }

  const data: Prisma.TaskUncheckedUpdateInput = {};
  if (dto.title !== undefined) data.title = dto.title.trim();
  if (dto.description !== undefined) data.description = dto.description?.trim() || null;
  if (dto.deadline !== undefined) {
    data.deadline = dto.deadline ? parseDateOnly(dto.deadline) : null;
  }
  if (dto.deadlineTime !== undefined) {
    data.deadlineTime = dto.deadlineTime || null;
  }
  if (dto.categoryId !== undefined) data.categoryId = dto.categoryId;

  if (dto.isCompleted !== undefined && dto.isCompleted !== existing.isCompleted) {
    data.isCompleted = dto.isCompleted;
    data.completedAt = dto.isCompleted ? new Date() : null;
  }

  if (nextIsSubmitted !== existing.isSubmitted) {
    data.isSubmitted = nextIsSubmitted;
    data.submittedAt = nextIsSubmitted ? new Date() : null;
  }

  return data;
}
