import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Attachment } from '@prisma/client';
import * as path from 'path';
import { LocalStorageService } from '../common/storage/local-storage.service';
import { PrismaService } from '../prisma/prisma.service';

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.txt',
  '.md',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.zip',
]);

@Injectable()
export class AttachmentsService {
  private readonly maxFileSizeBytes: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: LocalStorageService,
  ) {
    this.maxFileSizeBytes = Number(process.env.MAX_FILE_SIZE_BYTES ?? 5 * 1024 * 1024);
  }

  async uploadMany(
    userId: number,
    taskId: number,
    files: Express.Multer.File[],
  ): Promise<Attachment[]> {
    if (!files || files.length === 0) {
      throw new BadRequestException('At least one file is required');
    }

    const task = await this.prisma.task.findUnique({ where: { taskId } });
    if (!task) {
      throw new NotFoundException('Task not found');
    }
    if (task.userId !== userId) {
      throw new ForbiddenException('You do not have access to this task');
    }

    for (const file of files) {
      const ext = path.extname(path.basename(file.originalname)).toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        throw new BadRequestException(`Unsupported file type: ${ext || 'unknown'}`);
      }
      if (file.size > this.maxFileSizeBytes) {
        throw new BadRequestException(`File ${file.originalname} exceeds maximum allowed size`);
      }
    }

    const created: Attachment[] = [];
    for (const file of files) {
      const safeOriginalName = path.basename(file.originalname).slice(0, 255);
      const storageKey = await this.storage.saveFile(safeOriginalName, file.buffer);
      const record = await this.prisma.attachment.create({
        data: {
          taskId,
          fileName: safeOriginalName,
          filePath: storageKey,
        },
      });
      created.push(record);
    }

    return created;
  }

  async getDownloadInfo(
    userId: number,
    attachmentId: number,
  ): Promise<{ fileName: string; absolutePath: string }> {
    const attachment = await this.prisma.attachment.findUnique({
      where: { attachmentId },
      include: { task: { select: { userId: true } } },
    });
    if (!attachment) {
      throw new NotFoundException('Attachment not found');
    }
    if (attachment.task.userId !== userId) {
      throw new ForbiddenException('You do not have access to this attachment');
    }

    return {
      fileName: attachment.fileName,
      absolutePath: this.storage.resolveSafePath(attachment.filePath),
    };
  }

  async remove(userId: number, attachmentId: number): Promise<void> {
    const attachment = await this.prisma.attachment.findUnique({
      where: { attachmentId },
      include: { task: { select: { userId: true } } },
    });
    if (!attachment) {
      throw new NotFoundException('Attachment not found');
    }
    if (attachment.task.userId !== userId) {
      throw new ForbiddenException('You do not have access to this attachment');
    }

    await this.prisma.attachment.delete({ where: { attachmentId } });
    await this.storage.deleteFile(attachment.filePath);
  }
}
