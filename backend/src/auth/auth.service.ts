import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { User } from '@prisma/client';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

export type SanitizedUser = Omit<User, 'passwordHash'>;

export interface AuthSessionResult {
  accessToken: string;
  refreshToken: string;
  user: SanitizedUser;
}

export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async register(dto: RegisterDto): Promise<SanitizedUser> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });
    const user = await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email,
        passwordHash,
      },
    });

    return this.sanitizeUser(user);
  }

  async login(dto: LoginDto): Promise<AuthSessionResult> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isValid = await argon2.verify(user.passwordHash, dto.password);
    if (!isValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.issueSessionTokens(user);
  }

  async refresh(rawRefreshToken: string | undefined): Promise<AuthSessionResult> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token is required');
    }

    const tokenHash = this.hashRefreshToken(rawRefreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!stored) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Reuse detection: if a previously rotated/revoked token is presented again,
    // revoke all active refresh tokens for this user immediately.
    if (stored.revokedAt) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: stored.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Refresh token reuse detected');
    }

    if (stored.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('Refresh token expired');
    }

    const nextRawToken = this.generateRawRefreshToken();
    const nextTokenHash = this.hashRefreshToken(nextRawToken);
    const now = new Date();
    const nextExpiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);

    await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.update({
        where: { refreshTokenId: stored.refreshTokenId },
        data: { revokedAt: now },
      });
      await tx.refreshToken.create({
        data: {
          userId: stored.userId,
          tokenHash: nextTokenHash,
          expiresAt: nextExpiresAt,
        },
      });
    });

    const accessToken = await this.signAccessToken(stored.user.userId, stored.user.email);
    return {
      accessToken,
      refreshToken: nextRawToken,
      user: this.sanitizeUser(stored.user),
    };
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) {
      return;
    }

    const tokenHash = this.hashRefreshToken(rawRefreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async getProfile(userId: number): Promise<SanitizedUser> {
    const user = await this.prisma.user.findUnique({ where: { userId } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    return this.sanitizeUser(user);
  }

  private async issueSessionTokens(user: User): Promise<AuthSessionResult> {
    const accessToken = await this.signAccessToken(user.userId, user.email);
    const refreshToken = this.generateRawRefreshToken();
    const tokenHash = this.hashRefreshToken(refreshToken);
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

    await this.prisma.refreshToken.create({
      data: {
        userId: user.userId,
        tokenHash,
        expiresAt,
      },
    });

    return {
      accessToken,
      refreshToken,
      user: this.sanitizeUser(user),
    };
  }

  private async signAccessToken(userId: number, email: string): Promise<string> {
    const secret = this.configService.get<string>('JWT_ACCESS_SECRET', 'dev-access-secret');
    const expiresIn = this.configService.get<string>('JWT_ACCESS_EXPIRES_IN', '30m') as
      | number
      | `${number}${'s' | 'm' | 'h' | 'd'}`;
    return this.jwtService.signAsync({ sub: userId, email }, { secret, expiresIn });
  }

  private generateRawRefreshToken(): string {
    return randomBytes(48).toString('base64url');
  }

  private hashRefreshToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  private sanitizeUser(user: User): SanitizedUser {
    const { passwordHash: _omitted, ...safeUser } = user;
    void _omitted;
    return safeUser;
  }
}
