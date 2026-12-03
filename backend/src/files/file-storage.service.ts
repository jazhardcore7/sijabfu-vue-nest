import { randomUUID } from 'node:crypto';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { storageRoot } from '../config/env';

/** Private files under random names. The database stores paths relative to the storage folder. */
@Injectable()
export class FileStorage {
  private readonly logger = new Logger(FileStorage.name);

  /** Writes all files or none, and returns their paths in the same order. */
  async save(folder: string, contents: Buffer[]): Promise<string[]> {
    const paths = contents.map(() => `${folder}/${randomUUID()}.pdf`);
    await mkdir(this.absolute(folder), { recursive: true });
    // Settled, not Promise.all: a write that is still running would leave its file behind
    const writes = await Promise.allSettled(
      contents.map((content, i) => writeFile(this.absolute(paths[i]), content)),
    );
    const failed = writes.find((write) => write.status === 'rejected');
    if (failed) {
      await this.remove(paths);
      throw failed.reason;
    }
    return paths;
  }

  /** Never throws: the database is already right, so a leftover file is only logged. */
  async remove(paths: string[]): Promise<void> {
    for (const path of paths) {
      try {
        await rm(this.absolute(path), { force: true });
      } catch (error) {
        this.logger.error(`File ${path} was not removed`, error);
      }
    }
  }

  /** Absolute path and size, or null when there is no such file. */
  async find(path: string | null): Promise<{ path: string; size: number } | null> {
    if (!path) return null;
    const absolute = this.absolute(path);
    const info = await stat(absolute).catch(() => null);
    return info?.isFile() ? { path: absolute, size: info.size } : null;
  }

  private absolute(path: string): string {
    return join(storageRoot(), path);
  }
}
