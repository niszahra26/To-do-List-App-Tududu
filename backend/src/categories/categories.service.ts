import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Category } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UpsertCategoryDto } from './dto/category.dto';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllForUser(userId: number): Promise<Category[]> {
    return this.prisma.category.findMany({
      where: { userId },
      orderBy: { categoryName: 'asc' },
    });
  }

  async create(userId: number, dto: UpsertCategoryDto): Promise<Category> {
    const categoryName = dto.categoryName.trim();
    const existing = await this.prisma.category.findFirst({
      where: { userId, categoryName },
    });
    if (existing) {
      throw new ConflictException('Category already exists');
    }

    return this.prisma.category.create({
      data: { userId, categoryName },
    });
  }

  async update(userId: number, categoryId: number, dto: UpsertCategoryDto): Promise<Category> {
    const category = await this.prisma.category.findUnique({ where: { categoryId } });
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    if (category.userId !== userId) {
      throw new ForbiddenException('You do not have access to this category');
    }

    const categoryName = dto.categoryName.trim();
    const duplicate = await this.prisma.category.findFirst({
      where: { userId, categoryName, NOT: { categoryId } },
    });
    if (duplicate) {
      throw new ConflictException('Category already exists');
    }

    return this.prisma.category.update({
      where: { categoryId },
      data: { categoryName },
    });
  }

  async remove(userId: number, categoryId: number): Promise<void> {
    const category = await this.prisma.category.findUnique({ where: { categoryId } });
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    if (category.userId !== userId) {
      throw new ForbiddenException('You do not have access to this category');
    }

    await this.prisma.category.delete({ where: { categoryId } });
  }
}
