import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { CategoriesService } from './categories.service';

describe('CategoriesService', () => {
  let service: CategoriesService;
  let prisma: {
    category: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      category: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [CategoriesService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = module.get<CategoriesService>(CategoriesService);
  });

  describe('findAllForUser', () => {
    it('returns only categories belonging to the authenticated user', async () => {
      prisma.category.findMany.mockResolvedValue([{ categoryId: 1, userId: 5, categoryName: 'Math' }]);

      const result = await service.findAllForUser(5);

      expect(prisma.category.findMany).toHaveBeenCalledWith({
        where: { userId: 5 },
        orderBy: { categoryName: 'asc' },
      });
      expect(result).toHaveLength(1);
    });
  });

  describe('create', () => {
    it('trims categoryName and creates a category', async () => {
      prisma.category.findFirst.mockResolvedValue(null);
      prisma.category.create.mockResolvedValue({
        categoryId: 1,
        userId: 5,
        categoryName: 'PBKK',
      });

      const result = await service.create(5, { categoryName: '  PBKK  ' });

      expect(prisma.category.create).toHaveBeenCalledWith({
        data: { userId: 5, categoryName: 'PBKK' },
      });
      expect(result.categoryName).toBe('PBKK');
    });

    it('throws ConflictException when user already has a category with the same name', async () => {
      prisma.category.findFirst.mockResolvedValue({ categoryId: 2, userId: 5, categoryName: 'PBKK' });

      await expect(service.create(5, { categoryName: 'PBKK' })).rejects.toThrow(ConflictException);
    });
  });

  describe('update', () => {
    it('throws NotFoundException when category does not exist', async () => {
      prisma.category.findUnique.mockResolvedValue(null);
      await expect(service.update(5, 99, { categoryName: 'New' })).rejects.toThrow(NotFoundException);
    });

    it('throws ForbiddenException when category belongs to another user', async () => {
      prisma.category.findUnique.mockResolvedValue({ categoryId: 1, userId: 9, categoryName: 'Other' });
      await expect(service.update(5, 1, { categoryName: 'New' })).rejects.toThrow(ForbiddenException);
    });

    it('renames owned category when name is unique', async () => {
      prisma.category.findUnique.mockResolvedValue({ categoryId: 1, userId: 5, categoryName: 'Old' });
      prisma.category.findFirst.mockResolvedValue(null);
      prisma.category.update.mockResolvedValue({ categoryId: 1, userId: 5, categoryName: 'New' });

      const result = await service.update(5, 1, { categoryName: ' New ' });
      expect(result.categoryName).toBe('New');
    });
  });

  describe('remove', () => {
    it('throws ForbiddenException when deleting another user category', async () => {
      prisma.category.findUnique.mockResolvedValue({ categoryId: 1, userId: 9, categoryName: 'Other' });
      await expect(service.remove(5, 1)).rejects.toThrow(ForbiddenException);
    });

    it('deletes owned category (tasks become Uncategorized via SetNull)', async () => {
      prisma.category.findUnique.mockResolvedValue({ categoryId: 1, userId: 5, categoryName: 'Old' });
      prisma.category.delete.mockResolvedValue({ categoryId: 1 });

      await service.remove(5, 1);
      expect(prisma.category.delete).toHaveBeenCalledWith({ where: { categoryId: 1 } });
    });
  });
});
