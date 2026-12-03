import { Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CurrentUser } from '../common/decorators';
import type { User } from '../generated/prisma/client';
import { NotificationsService, type NotificationItem } from './notifications.service';

const BELL_ITEMS = 10;

/** The bell of every role (FR-NOT-1). */
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  async index(@CurrentUser() user: User): Promise<{ data: NotificationItem[]; unread: number }> {
    return {
      data: await this.notifications.latest(user, BELL_ITEMS),
      unread: await this.notifications.unreadCount(user),
    };
  }

  @HttpCode(200)
  @Post('read-all')
  async readAll(@CurrentUser() user: User): Promise<{ message: string }> {
    await this.notifications.readAll(user);
    return { message: 'Semua notifikasi ditandai dibaca.' };
  }

  @HttpCode(200)
  @Post(':id/read')
  async read(@CurrentUser() user: User, @Param('id') id: string): Promise<{ url: string }> {
    return { url: await this.notifications.open(id, user) };
  }
}
