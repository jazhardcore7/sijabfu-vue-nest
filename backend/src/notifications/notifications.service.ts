import { Injectable, NotFoundException } from '@nestjs/common';
import type { User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface NotificationItem {
  id: number;
  judul: string;
  pesan: string;
  url: string;
  read: boolean;
  createdAt: Date;
}

/** Notifications of the signed-in user; every query has their `userId` (FR-NOT-1). */
@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async latest(user: User, take: number): Promise<NotificationItem[]> {
    const rows = await this.prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { id: 'desc' },
      take,
    });
    return rows.map(({ id, judul, pesan, url, readAt, createdAt }) => ({
      id,
      judul,
      pesan,
      url: internalPath(url),
      read: readAt !== null,
      createdAt,
    }));
  }

  unreadCount(user: User): Promise<number> {
    return this.prisma.notification.count({ where: { userId: user.id, readAt: null } });
  }

  /** Marks it read and returns where it leads. 404 for another user's notification. */
  async open(id: string, user: User): Promise<string> {
    const row = /^\d{1,9}$/.test(id)
      ? await this.prisma.notification.findFirst({ where: { id: Number(id), userId: user.id } })
      : null;
    if (!row) throw new NotFoundException('Halaman tidak ditemukan.');
    await this.prisma.notification.updateMany({
      where: { id: row.id, readAt: null },
      data: { readAt: new Date() },
    });
    return internalPath(row.url);
  }

  async readAll(user: User): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { userId: user.id, readAt: null },
      data: { readAt: new Date() },
    });
  }
}

/** Only paths inside this app; anything else leads to the dashboard. */
export function internalPath(url: string): string {
  return /^\/(?![/\\])[^\\\s]*$/.test(url) ? url : '/dashboard';
}
