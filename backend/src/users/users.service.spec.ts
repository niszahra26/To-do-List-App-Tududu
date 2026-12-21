import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  let prisma: {
    user: {
      findUnique: jest.Mock;
      update: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [UsersService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('returns sanitized profile for authenticated user', async () => {
    prisma.user.findUnique.mockResolvedValue({
      userId: 1,
      name: 'Nisrina',
      email: 'student@its.ac.id',
      passwordHash: 'secret',
    });

    const profile = await service.getProfile(1);
    expect(profile).not.toHaveProperty('passwordHash');
    expect(profile.email).toBe('student@its.ac.id');
  });

  it('updates own username and email and normalizes email', async () => {
    prisma.user.findUnique
      .mockResolvedValueOnce({ userId: 1, name: 'Old', email: 'old@its.ac.id' })
      .mockResolvedValueOnce(null);
    prisma.user.update.mockResolvedValue({
      userId: 1,
      name: 'New Name',
      email: 'new@its.ac.id',
      passwordHash: 'secret',
    });

    const updated = await service.updateProfile(1, {
      name: '  New Name ',
      email: '  NEW@ITS.ac.id ',
    });
    expect(updated.name).toBe('New Name');
    expect(updated.email).toBe('new@its.ac.id');
    expect(updated).not.toHaveProperty('passwordHash');
  });

  it('rejects duplicate email belonging to another user', async () => {
    prisma.user.findUnique
      .mockResolvedValueOnce({ userId: 1, name: 'User 1', email: 'u1@its.ac.id' })
      .mockResolvedValueOnce({ userId: 2, email: 'taken@its.ac.id' });

    await expect(
      service.updateProfile(1, { name: 'User 1', email: 'taken@its.ac.id' }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects whitespace-only username and missing user', async () => {
    prisma.user.findUnique.mockResolvedValueOnce(null);
    await expect(service.getProfile(999)).rejects.toThrow(NotFoundException);

    prisma.user.findUnique.mockResolvedValueOnce({ userId: 1 });
    await expect(
      service.updateProfile(1, { name: '   ', email: 'u1@its.ac.id' }),
    ).rejects.toThrow(BadRequestException);
  });
});
