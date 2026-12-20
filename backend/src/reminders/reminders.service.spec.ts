import { Test, TestingModule } from '@nestjs/testing';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { RemindersService } from './reminders.service';

describe('RemindersService', () => {
  let service: RemindersService;
  let prisma: {
    task: { findMany: jest.Mock; findUnique: jest.Mock };
    user: { findUnique: jest.Mock };
    emailNotification: { findUnique: jest.Mock; upsert: jest.Mock };
  };
  let mail: { sendDeadlineReminderEmail: jest.Mock };

  beforeEach(async () => {
    prisma = {
      task: { findMany: jest.fn(), findUnique: jest.fn() },
      user: { findUnique: jest.fn() },
      emailNotification: { findUnique: jest.fn(), upsert: jest.fn() },
    };
    mail = {
      sendDeadlineReminderEmail: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RemindersService,
        { provide: PrismaService, useValue: prisma },
        { provide: MailService, useValue: mail },
      ],
    }).compile();

    service = module.get<RemindersService>(RemindersService);
  });

  it('sends reminder for eligible On Progress task and records SENT', async () => {
    const deadline = new Date('2026-12-22T00:00:00.000Z');
    const now = new Date(2026, 11, 21, 9, 1, 0, 0);

    prisma.task.findMany.mockResolvedValue([
      {
        taskId: 10,
        userId: 1,
        title: 'Final Report',
        deadline,
        deadlineTime: '23:59',
        isCompleted: false,
        isSubmitted: false,
        user: {
          userId: 1,
          name: 'Nisrina',
          email: 'nisrina@its.ac.id',
          emailRemindersEnabled: true,
          reminderDaysBefore: 1,
          reminderTime: '09:00',
        },
        shares: [],
      },
    ]);
    prisma.emailNotification.findUnique.mockResolvedValue(null);
    prisma.task.findUnique.mockResolvedValue({
      taskId: 10,
      userId: 1,
      title: 'Final Report',
      deadline,
      deadlineTime: '23:59',
      isCompleted: true,
      isSubmitted: false,
      subtasks: [{ isCompleted: true }, { isCompleted: false }],
      shares: [],
    });
    prisma.user.findUnique.mockResolvedValue({
      name: 'Nisrina',
      email: 'nisrina@its.ac.id',
      emailRemindersEnabled: true,
    });

    await service.processDueReminders(now);

    expect(mail.sendDeadlineReminderEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        toEmail: 'nisrina@its.ac.id',
        taskTitle: 'Final Report',
        progressPercent: 50,
        statusLabel: 'Completed - Not Submitted',
      }),
    );
    expect(prisma.emailNotification.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ status: 'SENT' }),
      }),
    );
  });

  it('skips duplicate delivery when already marked SENT', async () => {
    const deadline = new Date('2026-12-22T00:00:00.000Z');
    const now = new Date(2026, 11, 21, 9, 1, 0, 0);

    prisma.task.findMany.mockResolvedValue([
      {
        taskId: 10,
        userId: 1,
        title: 'Final Report',
        deadline,
        deadlineTime: '23:59',
        isCompleted: false,
        isSubmitted: false,
        user: {
          userId: 1,
          name: 'Nisrina',
          email: 'nisrina@its.ac.id',
          emailRemindersEnabled: true,
          reminderDaysBefore: 1,
          reminderTime: '09:00',
        },
        shares: [],
      },
    ]);
    prisma.emailNotification.findUnique.mockResolvedValue({ status: 'SENT' });

    await service.processDueReminders(now);
    expect(mail.sendDeadlineReminderEmail).not.toHaveBeenCalled();
  });

  it('records FAILED without marking SENT when mail delivery throws', async () => {
    const deadline = new Date('2026-12-22T00:00:00.000Z');
    const now = new Date(2026, 11, 21, 9, 1, 0, 0);

    prisma.task.findMany.mockResolvedValue([
      {
        taskId: 10,
        userId: 1,
        title: 'Final Report',
        deadline,
        deadlineTime: '23:59',
        isCompleted: false,
        isSubmitted: false,
        user: {
          userId: 1,
          name: 'Nisrina',
          email: 'nisrina@its.ac.id',
          emailRemindersEnabled: true,
          reminderDaysBefore: 1,
          reminderTime: '09:00',
        },
        shares: [],
      },
    ]);
    prisma.emailNotification.findUnique.mockResolvedValue(null);
    prisma.task.findUnique.mockResolvedValue({
      taskId: 10,
      userId: 1,
      title: 'Final Report',
      deadline,
      deadlineTime: '23:59',
      isCompleted: false,
      isSubmitted: false,
      subtasks: [],
      shares: [],
    });
    prisma.user.findUnique.mockResolvedValue({
      name: 'Nisrina',
      email: 'nisrina@its.ac.id',
      emailRemindersEnabled: true,
    });
    mail.sendDeadlineReminderEmail.mockRejectedValue(new Error('SMTP timeout'));

    await service.processDueReminders(now);

    expect(prisma.emailNotification.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ status: 'FAILED', errorMessage: 'SMTP timeout' }),
      }),
    );
  });
});
