import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let prisma: {
    user: {
      findUnique: jest.Mock;
      create: jest.Mock;
    };
    refreshToken: {
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let jwtService: {
    signAsync: jest.Mock;
    verifyAsync: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      refreshToken: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: typeof prisma) => Promise<unknown>) => cb(prisma)),
    };

    jwtService = {
      signAsync: jest.fn().mockResolvedValue('signed-access-token'),
      verifyAsync: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwtService },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, fallback?: string) => {
              const map: Record<string, string> = {
                JWT_ACCESS_SECRET: 'test-access-secret',
                JWT_REFRESH_SECRET: 'test-refresh-secret',
                JWT_ACCESS_EXPIRES_IN: '30m',
                JWT_REFRESH_EXPIRES_IN: '7d',
              };
              return map[key] ?? fallback;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('register', () => {
    it('hashes password with Argon2id, normalizes email, and omits passwordHash', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
        userId: 1,
        name: data.name,
        email: data.email,
        passwordHash: data.passwordHash,
        createdAt: new Date('2026-12-19T00:00:00Z'),
        updatedAt: new Date('2026-12-19T00:00:00Z'),
      }));

      const result = await service.register({
        name: 'Nisrina',
        email: '  Student@ITS.ac.id ',
        password: 'StrongPassword123!',
      });

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'student@its.ac.id' },
      });
      const createCall = prisma.user.create.mock.calls[0][0] as {
        data: { passwordHash: string; email: string };
      };
      expect(createCall.data.email).toBe('student@its.ac.id');
      expect(createCall.data.passwordHash).toMatch(/^\$argon2id\$/);
      expect(result).not.toHaveProperty('passwordHash');
      expect(result.email).toBe('student@its.ac.id');
    });

    it('throws ConflictException when email already exists', async () => {
      prisma.user.findUnique.mockResolvedValue({ userId: 1, email: 'student@its.ac.id' });

      await expect(
        service.register({
          name: 'Nisrina',
          email: 'student@its.ac.id',
          password: 'StrongPassword123!',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('login', () => {
    it('verifies Argon2id password, stores hashed refresh token, and returns accessToken + user', async () => {
      const passwordHash = await argon2.hash('StrongPassword123!', { type: argon2.argon2id });
      prisma.user.findUnique.mockResolvedValue({
        userId: 1,
        name: 'Nisrina',
        email: 'student@its.ac.id',
        passwordHash,
        createdAt: new Date('2026-12-19T00:00:00Z'),
        updatedAt: new Date('2026-12-19T00:00:00Z'),
      });
      prisma.refreshToken.create.mockResolvedValue({ refreshTokenId: 10 });

      const result = await service.login({
        email: 'student@its.ac.id',
        password: 'StrongPassword123!',
      });

      expect(jwtService.signAsync).toHaveBeenCalledWith(
        { sub: 1, email: 'student@its.ac.id' },
        { secret: 'test-access-secret', expiresIn: '30m' },
      );
      expect(prisma.refreshToken.create).toHaveBeenCalledTimes(1);
      const tokenCreate = prisma.refreshToken.create.mock.calls[0][0] as {
        data: { tokenHash: string; userId: number; expiresAt: Date };
      };
      expect(tokenCreate.data.userId).toBe(1);
      expect(tokenCreate.data.tokenHash).not.toBe(result.refreshToken);
      expect(result.accessToken).toBe('signed-access-token');
      expect(result.user).not.toHaveProperty('passwordHash');
    });

    it('throws UnauthorizedException for unknown email', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login({ email: 'missing@its.ac.id', password: 'StrongPassword123!' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException for wrong password', async () => {
      const passwordHash = await argon2.hash('StrongPassword123!', { type: argon2.argon2id });
      prisma.user.findUnique.mockResolvedValue({
        userId: 1,
        name: 'Nisrina',
        email: 'student@its.ac.id',
        passwordHash,
      });

      await expect(
        service.login({ email: 'student@its.ac.id', password: 'WrongPassword!' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('refresh', () => {
    it('rotates a valid refresh token and issues new access and refresh tokens', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue({
        refreshTokenId: 10,
        userId: 1,
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
        user: {
          userId: 1,
          name: 'Nisrina',
          email: 'student@its.ac.id',
          passwordHash: 'secret',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });
      prisma.refreshToken.update.mockResolvedValue({});
      prisma.refreshToken.create.mockResolvedValue({});

      const result = await service.refresh('raw-refresh-token');

      expect(prisma.refreshToken.update).toHaveBeenCalledWith({
        where: { refreshTokenId: 10 },
        data: { revokedAt: expect.any(Date) },
      });
      expect(prisma.refreshToken.create).toHaveBeenCalledTimes(1);
      expect(result.accessToken).toBe('signed-access-token');
      expect(result.refreshToken).not.toBe('raw-refresh-token');
      expect(result.user).not.toHaveProperty('passwordHash');
    });

    it('revokes all user refresh tokens on reuse of a revoked token', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue({
        refreshTokenId: 10,
        userId: 1,
        revokedAt: new Date('2026-12-19T00:00:00Z'),
        expiresAt: new Date(Date.now() + 60_000),
        user: { userId: 1, email: 'student@its.ac.id' },
      });
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 2 });

      await expect(service.refresh('reused-token')).rejects.toThrow(UnauthorizedException);
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { userId: 1, revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
    });

    it('throws UnauthorizedException for expired or missing refresh token', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(null);
      await expect(service.refresh('unknown-token')).rejects.toThrow(UnauthorizedException);

      prisma.refreshToken.findUnique.mockResolvedValue({
        refreshTokenId: 11,
        userId: 1,
        revokedAt: null,
        expiresAt: new Date(Date.now() - 10_000),
        user: { userId: 1, email: 'student@its.ac.id' },
      });
      await expect(service.refresh('expired-token')).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('logout', () => {
    it('revokes active refresh token when present', async () => {
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });

      await service.logout('raw-refresh-token');

      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { tokenHash: expect.any(String), revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
    });

    it('completes silently when no refresh token is provided', async () => {
      await expect(service.logout(undefined)).resolves.toBeUndefined();
      expect(prisma.refreshToken.updateMany).not.toHaveBeenCalled();
    });
  });
});
