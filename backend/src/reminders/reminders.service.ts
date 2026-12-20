import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';

const REMINDER_TYPE = 'DEADLINE_REMINDER';
const REMINDER_WINDOW_MS = 5 * 60_000;

function parseDeadlineDateTime(deadline: Date, deadlineTime: string | null): Date {
  const isoDate = deadline.toISOString().slice(0, 10);
  const [year, month, day] = isoDate.split('-').map(Number);
  const [hh, mm] = (deadlineTime ?? '23:59').split(':').map(Number);
  return new Date(year, month - 1, day, hh || 0, mm || 0, 0, 0);
}

function computeScheduledReminderAt(
  deadline: Date,
  daysBefore: number,
  reminderTime: string,
): Date {
  const isoDate = deadline.toISOString().slice(0, 10);
  const [year, month, day] = isoDate.split('-').map(Number);
  const [hh, mm] = reminderTime.split(':').map(Number);
  return new Date(year, month - 1, day - daysBefore, hh || 0, mm || 0, 0, 0);
}

function computeProgressPercent(
  isCompleted: boolean,
  subtasks: Array<{ isCompleted: boolean }>,
): number {
  if (subtasks.length === 0) {
    return isCompleted ? 100 : 0;
  }
  const done = subtasks.filter((s) => s.isCompleted).length;
  return Math.round((done / subtasks.length) * 100);
}

@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);
  private isRunning = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async handleCron(): Promise<void> {
    await this.processDueReminders(new Date());
  }

  async processDueReminders(now: Date = new Date()): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;

    try {
      const candidateTasks = await this.prisma.task.findMany({
        where: {
          isSubmitted: false,
          deadline: { not: null },
        },
        include: {
          user: {
            select: {
              userId: true,
              name: true,
              email: true,
              emailRemindersEnabled: true,
              reminderDaysBefore: true,
              reminderTime: true,
            },
          },
          shares: {
            where: { status: 'ACCEPTED', revokedAt: null },
            include: {
              invitedUser: {
                select: {
                  userId: true,
                  name: true,
                  email: true,
                  emailRemindersEnabled: true,
                  reminderDaysBefore: true,
                  reminderTime: true,
                },
              },
            },
          },
        },
      });

      for (const task of candidateTasks) {
        if (!task.deadline) continue;
        const deadlineDt = parseDeadlineDateTime(task.deadline, task.deadlineTime);
        if (deadlineDt.getTime() <= now.getTime()) continue;

        const recipientMap = new Map<number, typeof task.user>();
        recipientMap.set(task.user.userId, task.user);
        for (const share of task.shares) {
          recipientMap.set(share.invitedUser.userId, share.invitedUser);
        }

        for (const recipient of recipientMap.values()) {
          if (!recipient.emailRemindersEnabled || !recipient.email) continue;

          const scheduledAt = computeScheduledReminderAt(
            task.deadline,
            recipient.reminderDaysBefore,
            recipient.reminderTime,
          );

          const elapsedMs = now.getTime() - scheduledAt.getTime();
          if (elapsedMs < 0 || elapsedMs > REMINDER_WINDOW_MS) continue;
          if (scheduledAt.getTime() >= deadlineDt.getTime()) continue;

          await this.deliverIfEligible(task.taskId, recipient.userId, scheduledAt);
        }
      }
    } catch (err) {
      this.logger.error(
        'Error during deadline reminder scan',
        err instanceof Error ? err.stack : String(err),
      );
    } finally {
      this.isRunning = false;
    }
  }

  private async deliverIfEligible(
    taskId: number,
    userId: number,
    scheduledAt: Date,
  ): Promise<void> {
    const existing = await this.prisma.emailNotification.findUnique({
      where: {
        userId_taskId_type_scheduledAt: {
          userId,
          taskId,
          type: REMINDER_TYPE,
          scheduledAt,
        },
      },
    });
    if (existing?.status === 'SENT') return;

    // Re-verify latest task state, preferences, and user access immediately before sending
    const freshTask = await this.prisma.task.findUnique({
      where: { taskId },
      include: {
        subtasks: { select: { isCompleted: true } },
        shares: {
          where: { invitedUserId: userId, status: 'ACCEPTED', revokedAt: null },
          select: { shareId: true },
        },
      },
    });
    if (!freshTask || freshTask.isSubmitted || !freshTask.deadline) return;

    const hasAccess = freshTask.userId === userId || freshTask.shares.length > 0;
    if (!hasAccess) return;

    const freshUser = await this.prisma.user.findUnique({
      where: { userId },
      select: {
        name: true,
        email: true,
        emailRemindersEnabled: true,
      },
    });
    if (!freshUser || !freshUser.emailRemindersEnabled || !freshUser.email) return;

    const deadlineDate = freshTask.deadline.toISOString().slice(0, 10);
    const deadlineTime = freshTask.deadlineTime ?? '23:59';
    const progressPercent = computeProgressPercent(
      freshTask.isCompleted,
      freshTask.subtasks,
    );
    const statusLabel = freshTask.isCompleted
      ? 'Completed - Not Submitted'
      : 'On Progress';

    try {
      await this.mail.sendDeadlineReminderEmail({
        toEmail: freshUser.email,
        userName: freshUser.name,
        taskTitle: freshTask.title,
        deadlineDate,
        deadlineTime,
        progressPercent,
        statusLabel,
      });

      await this.prisma.emailNotification.upsert({
        where: {
          userId_taskId_type_scheduledAt: {
            userId,
            taskId,
            type: REMINDER_TYPE,
            scheduledAt,
          },
        },
        update: {
          status: 'SENT',
          sentAt: new Date(),
          errorMessage: null,
        },
        create: {
          userId,
          taskId,
          type: REMINDER_TYPE,
          scheduledAt,
          status: 'SENT',
          sentAt: new Date(),
          errorMessage: null,
        },
      });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `Failed to send reminder for task ${taskId} to user ${userId}: ${errorMessage}`,
      );
      await this.prisma.emailNotification.upsert({
        where: {
          userId_taskId_type_scheduledAt: {
            userId,
            taskId,
            type: REMINDER_TYPE,
            scheduledAt,
          },
        },
        update: {
          status: 'FAILED',
          sentAt: null,
          errorMessage,
        },
        create: {
          userId,
          taskId,
          type: REMINDER_TYPE,
          scheduledAt,
          status: 'FAILED',
          sentAt: null,
          errorMessage,
        },
      });
    }
  }
}
