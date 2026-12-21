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

export const MAX_ATTACHMENTS_PER_TASK = 3;
export const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024;

interface FormatSpec {
  mimeType: string;
  inlineAllowed: boolean;
  matchesContent: (buf: Buffer) => boolean;
}

const isZipContainer = (buf: Buffer): boolean =>
  buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;

const FORMAT_SPECS: Record<string, FormatSpec> = {
  '.jpg': {
    mimeType: 'image/jpeg',
    inlineAllowed: true,
    matchesContent: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  '.jpeg': {
    mimeType: 'image/jpeg',
    inlineAllowed: true,
    matchesContent: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  '.png': {
    mimeType: 'image/png',
    inlineAllowed: true,
    matchesContent: (b) =>
      b.length >= 4 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  },
  '.webp': {
    mimeType: 'image/webp',
    inlineAllowed: true,
    matchesContent: (b) =>
      b.length >= 12 &&
      b.subarray(0, 4).toString('ascii') === 'RIFF' &&
      b.subarray(8, 12).toString('ascii') === 'WEBP',
  },
  '.pdf': {
    mimeType: 'application/pdf',
    inlineAllowed: true,
    matchesContent: (b) => b.length >= 5 && b.subarray(0, 5).toString('ascii') === '%PDF-',
  },
  '.docx': {
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    inlineAllowed: false,
    matchesContent: isZipContainer,
  },
  '.xlsx': {
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    inlineAllowed: false,
    matchesContent: isZipContainer,
  },
  '.pptx': {
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    inlineAllowed: false,
    matchesContent: isZipContainer,
  },
  '.txt': {
    mimeType: 'text/plain',
    inlineAllowed: false,
    matchesContent: (b) => !b.includes(0x00),
  },
};

@Injectable()
export class AttachmentsService {
  private readonly maxFileSizeBytes: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: LocalStorageService,
  ) {
    this.maxFileSizeBytes = Number(
      process.env.MAX_FILE_SIZE_BYTES ?? MAX_ATTACHMENT_SIZE_BYTES,
    );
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

    const existingCount = await this.prisma.attachment.count({ where: { taskId } });
    if (existingCount + files.length > MAX_ATTACHMENTS_PER_TASK) {
      throw new BadRequestException('A task can have a maximum of 3 attachments.');
    }

    const validatedSpecs: FormatSpec[] = [];
    for (const file of files) {
      if (file.size > this.maxFileSizeBytes) {
        throw new BadRequestException('File size exceeds the 10 MB limit.');
      }

      const ext = path.extname(path.basename(file.originalname)).toLowerCase();
      const spec = FORMAT_SPECS[ext];
      if (!spec || !spec.matchesContent(file.buffer)) {
        throw new BadRequestException('Unsupported file format.');
      }
      if (
        file.mimetype &&
        file.mimetype !== 'application/octet-stream' &&
        file.mimetype !== spec.mimeType &&
        !(ext === '.jpg' && file.mimetype === 'image/jpg')
      ) {
        throw new BadRequestException('Unsupported file format.');
      }
      validatedSpecs.push(spec);
    }

    const created: Attachment[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const spec = validatedSpecs[i];
      const safeOriginalName = path.basename(file.originalname).slice(0, 255);
      const storageKey = await this.storage.saveFile(safeOriginalName, file.buffer);
      const record = await this.prisma.attachment.create({
        data: {
          taskId,
          fileName: safeOriginalName,
          filePath: storageKey,
          fileSize: file.size,
          mimeType: spec.mimeType,
        },
      });
      created.push(record);
    }

    return created;
  }

  async getFileAccessInfo(
    userId: number,
    attachmentId: number,
    requestedDisposition: 'inline' | 'attachment' = 'attachment',
  ): Promise<{
    fileName: string;
    absolutePath: string;
    mimeType: string;
    disposition: 'inline' | 'attachment';
  }> {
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

    const ext = path.extname(attachment.fileName).toLowerCase();
    const spec = FORMAT_SPECS[ext];
    const mimeType = spec?.mimeType ?? attachment.mimeType ?? 'application/octet-stream';
    const disposition =
      requestedDisposition === 'inline' && spec?.inlineAllowed ? 'inline' : 'attachment';

    return {
      fileName: attachment.fileName,
      absolutePath: this.storage.resolveSafePath(attachment.filePath),
      mimeType,
      disposition,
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
