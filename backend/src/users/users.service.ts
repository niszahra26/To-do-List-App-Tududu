import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { User } from '@prisma/client';
import { SanitizedUser } from '../auth/auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateNotificationPreferencesDto } from './dto/update-notification-preferences.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(userId: number): Promise<SanitizedUser> {
    const user = await this.prisma.user.findUnique({ where: { userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return this.sanitize(user);
  }

  async updateProfile(userId: number, dto: UpdateProfileDto): Promise<SanitizedUser> {
    const existing = await this.prisma.user.findUnique({ where: { userId } });
    if (!existing) {
      throw new NotFoundException('User not found');
    }

    const name = dto.name.trim();
    const email = dto.email.trim().toLowerCase();
    if (!name) {
      throw new BadRequestException('Username must not be empty');
    }

    const duplicate = await this.prisma.user.findUnique({ where: { email } });
    if (duplicate && duplicate.userId !== userId) {
      throw new ConflictException('Email address is already in use');
    }

    const updated = await this.prisma.user.update({
      where: { userId },
      data: { name, email },
    });

    return this.sanitize(updated);
  }

  async updateNotificationPreferences(
    userId: number,
    dto: UpdateNotificationPreferencesDto,
  ): Promise<SanitizedUser> {
    const existing = await this.prisma.user.findUnique({ where: { userId } });
    if (!existing) {
      throw new NotFoundException('User not found');
    }

    const updated = await this.prisma.user.update({
      where: { userId },
      data: {
        emailRemindersEnabled: dto.emailRemindersEnabled,
        ...(dto.emailRemindersEnabled && dto.reminderDaysBefore !== undefined
          ? { reminderDaysBefore: dto.reminderDaysBefore }
          : {}),
        ...(dto.emailRemindersEnabled && dto.reminderTime !== undefined
          ? { reminderTime: dto.reminderTime }
          : {}),
      },
    });

    return this.sanitize(updated);
  }

  private sanitize(user: User): SanitizedUser {
    const { passwordHash: _omitted, ...safe } = user;
    void _omitted;
    return safe;
  }
}
