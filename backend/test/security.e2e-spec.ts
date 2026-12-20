import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { AllExceptionsFilter } from './../src/common/filters/http-exception.filter';
import { PrismaService } from './../src/prisma/prisma.service';

describe('Security & Validation (e2e)', () => {
  let app: INestApplication;
  let jwtService: JwtService;
  let accessSecret: string;

  const mockPrisma = {
    onModuleInit: jest.fn(),
    onModuleDestroy: jest.fn(),
    task: {
      findUnique: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
    },
    category: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    workingPlan: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    taskShare: {
      findUnique: jest.fn().mockResolvedValue(null),
    },
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .compile();

    jwtService = moduleFixture.get<JwtService>(JwtService);
    accessSecret = moduleFixture
      .get<ConfigService>(ConfigService)
      .get<string>('JWT_ACCESS_SECRET', 'dev-access-secret');
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.use(
      helmet({
        contentSecurityPolicy: {
          directives: {
            defaultSrc: ["'self'"],
            objectSrc: ["'none'"],
          },
        },
      }),
    );
    app.enableCors({ origin: 'http://localhost:5173', credentials: true });
    app.useGlobalFilters(new AllExceptionsFilter());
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

  it('sets Helmet security headers and CORS allow-origin for approved origin', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/health')
      .set('Origin', 'http://localhost:5173')
      .expect(200);

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('rejects unauthenticated requests to protected endpoints with 401', async () => {
    await request(app.getHttpServer()).get('/api/tasks').expect(401);
    await request(app.getHttpServer()).get('/api/categories').expect(401);
    await request(app.getHttpServer()).get('/api/working-plans').expect(401);
  });

  it('rejects non-whitelisted properties in DTO payloads with 400', async () => {
    const token = await jwtService.signAsync(
      { sub: 1, email: 'student@its.ac.id' },
      { secret: accessSecret },
    );

    await request(app.getHttpServer())
      .post('/api/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Valid Title', userId: 999 })
      .expect(400);
  });

  it('enforces ownership checks (403) and hides internal errors (500)', async () => {
    const token = await jwtService.signAsync(
      { sub: 1, email: 'student@its.ac.id' },
      { secret: accessSecret },
    );

    mockPrisma.task.findUnique.mockResolvedValueOnce({ taskId: 10, userId: 2 });
    await request(app.getHttpServer())
      .get('/api/tasks/10')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);

    mockPrisma.task.findUnique.mockRejectedValueOnce(new Error('DB connection string secret'));
    const errRes = await request(app.getHttpServer())
      .get('/api/tasks/10')
      .set('Authorization', `Bearer ${token}`)
      .expect(500);

    expect(errRes.body.message).toBe('Internal server error');
    expect(JSON.stringify(errRes.body)).not.toContain('DB connection string secret');
  });
});
