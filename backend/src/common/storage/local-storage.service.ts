import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { mkdir, unlink, writeFile } from 'fs/promises';
import * as path from 'path';

@Injectable()
export class LocalStorageService {
  private readonly uploadRoot: string;

  constructor() {
    this.uploadRoot = path.resolve(process.env.UPLOAD_DIR ?? './uploads');
  }

  async saveFile(originalName: string, buffer: Buffer): Promise<string> {
    await mkdir(this.uploadRoot, { recursive: true });
    const ext = path.extname(path.basename(originalName)).toLowerCase();
    const storageKey = `${randomUUID()}${ext}`;
    const targetPath = this.resolveSafePath(storageKey);
    await writeFile(targetPath, buffer);
    return storageKey;
  }

  resolveSafePath(storageKey: string): string {
    const resolved = path.resolve(this.uploadRoot, path.basename(storageKey));
    if (!resolved.startsWith(`${this.uploadRoot}${path.sep}`) && resolved !== this.uploadRoot) {
      throw new BadRequestException('Invalid file path');
    }
    return resolved;
  }

  async deleteFile(storageKey: string): Promise<void> {
    try {
      const targetPath = this.resolveSafePath(storageKey);
      await unlink(targetPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error;
      }
    }
  }
}
