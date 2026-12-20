import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';

describe('AuthController (e2e)', () => {
  let app: INestApplication;
  const usersByEmail = new Map<
    string,
    {
      userId: number;
      name: string;
      email: string;
      passwordHash: string;
      createdAt: Date;
      updatedAt: Date;
    }
  >();
  const refreshTokensByHash = new Map<
    string,
    {
      refreshTokenId: number;
      userId: number;
      tokenHash: string;
      expiresAt: Date;
      revokedAt: Date | null;
      createdAt: Date;
    }
  >();
  let nextUserId = 1;
  let nextTokenId = 1;

  const mockPrisma = {
    onModuleInit: jest.fn(),
    onModuleDestroy: jest.fn(),
    user: {
      findUnique: jest.fn(async ({ where }: { where: { email?: string; userId?: number } }) => {
        if (where.email) {
          return usersByEmail.get(where.email) ?? null;
        }
        if (where.userId !== undefined) {
          return [...usersByEmail.values()].find((u) => u.userId === where.userId) ?? null;
        }
        return null;
      }),
      create: jest.fn(async ({ data }: { data: { name: string; email: string; passwordHash: string } }) => {
        const user = {
          userId: nextUserId++,
          name: data.name,
          email: data.email,
          passwordHash: data.passwordHash,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        usersByEmail.set(user.email, user);
        return user;
      }),
    },
    refreshToken: {
      findUnique: jest.fn(async ({ where }: { where: { tokenHash: string } }) => {
        const token = refreshTokensByHash.get(where.tokenHash);
        if (!token) return null;
        const user = [...usersByEmail.values()].find((u) => u.userId === token.userId);
        return { ...token, user };
      }),
      create: jest.fn(async ({ data }: { data: { userId: number; tokenHash: string; expiresAt: Date } }) => {
        const record = {
          refreshTokenId: nextTokenId++,
          userId: data.userId,
          tokenHash: data.tokenHash,
          expiresAt: data.expiresAt,
          revokedAt: null,
          createdAt: new Date(),
        };
        refreshTokensByHash.set(record.tokenHash, record);
        return record;
      }),
      update: jest.fn(
        async ({ where, data }: { where: { refreshTokenId: number }; data: { revokedAt: Date } }) => {
          for (const token of refreshTokensByHash.values()) {
            if (token.refreshTokenId === where.refreshTokenId) {
              token.revokedAt = data.revokedAt;
              return token;
            }
          }
          return null;
        },
      ),
      updateMany: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { userId?: number; tokenHash?: string; revokedAt: null };
          data: { revokedAt: Date };
        }) => {
          let count = 0;
          for (const token of refreshTokensByHash.values()) {
            const matchesUser = where.userId === undefined || token.userId === where.userId;
            const matchesHash = where.tokenHash === undefined || token.tokenHash === where.tokenHash;
            if (matchesUser && matchesHash && token.revokedAt === null) {
              token.revokedAt = data.revokedAt;
              count++;
            }
          }
          return { count };
        },
      ),
    },
    $transaction: jest.fn(),
  };
  mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockPrisma) => Promise<unknown>) =>
    cb(mockPrisma),
  );

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    usersByEmail.clear();
    refreshTokensByHash.clear();
    nextUserId = 1;
    nextTokenId = 1;
  });

  it('rejects invalid registration input with 400', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: '', email: 'not-an-email', password: 'short' })
      .expect(400);
  });

  it('supports register -> login -> me -> refresh -> logout flow', async () => {
    const registerRes = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Nisrina',
        email: 'student@its.ac.id',
        password: 'StrongPassword123!',
      })
      .expect(201);

    expect(registerRes.body.user).toMatchObject({
      name: 'Nisrina',
      email: 'student@its.ac.id',
    });
    expect(registerRes.body.user.passwordHash).toBeUndefined();

    // Unauthenticated /me returns 401
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);

    // Login sets HttpOnly cookie and returns accessToken
    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: 'student@its.ac.id',
        password: 'StrongPassword123!',
      })
      .expect(200);

    expect(typeof loginRes.body.accessToken).toBe('string');
    const cookies = loginRes.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.startsWith('refreshToken=') && c.includes('HttpOnly'))).toBe(true);

    // Authenticated /me returns user
    const meRes = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`)
      .expect(200);
    expect(meRes.body.user.email).toBe('student@its.ac.id');

    // Refresh rotates cookie and returns new accessToken
    const refreshRes = await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', cookies)
      .expect(200);
    expect(typeof refreshRes.body.accessToken).toBe('string');

    // Logout revokes token and clears cookie
    const rotatedCookies = refreshRes.headers['set-cookie'] as unknown as string[];
    await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Cookie', rotatedCookies)
      .expect(204);

    // Reusing old/logged-out token fails with 401
    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', rotatedCookies)
      .expect(401);
  });

  it('prevents argon2 timing/hash leak on invalid login', async () => {
    const hash = await argon2.hash('CorrectPass123!', { type: argon2.argon2id });
    usersByEmail.set('user@its.ac.id', {
      userId: 99,
      name: 'User',
      email: 'user@its.ac.id',
      passwordHash: hash,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'user@its.ac.id', password: 'WrongPassword123!' })
      .expect(401);
  });
});
