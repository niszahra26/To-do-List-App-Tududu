import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard } from './jwt-auth.guard';

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;
  let jwtService: { verifyAsync: jest.Mock };

  beforeEach(() => {
    jwtService = { verifyAsync: jest.fn() };
    const configService = {
      get: jest.fn().mockReturnValue('test-access-secret'),
    } as unknown as ConfigService;
    guard = new JwtAuthGuard(jwtService as unknown as JwtService, configService);
  });

  function createContext(authHeader?: string): ExecutionContext {
    const request: { headers: Record<string, string | undefined>; user?: unknown } = {
      headers: { authorization: authHeader },
    };
    return {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;
  }

  it('allows valid Bearer token and attaches user to request', async () => {
    jwtService.verifyAsync.mockResolvedValue({ sub: 7, email: 'student@its.ac.id' });
    const ctx = createContext('Bearer valid-jwt');

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    const req = ctx.switchToHttp().getRequest<{ user?: { userId: number; email: string } }>();
    expect(req.user).toEqual({ userId: 7, email: 'student@its.ac.id' });
  });

  it('throws UnauthorizedException when Authorization header is missing or malformed', async () => {
    await expect(guard.canActivate(createContext(undefined))).rejects.toThrow(UnauthorizedException);
    await expect(guard.canActivate(createContext('Basic abc'))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('throws UnauthorizedException when JWT verification fails', async () => {
    jwtService.verifyAsync.mockRejectedValue(new Error('expired'));
    await expect(guard.canActivate(createContext('Bearer expired-jwt'))).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
