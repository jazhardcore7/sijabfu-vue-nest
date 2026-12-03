import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, Roles } from '../common/decorators';
import type { User } from '../generated/prisma/client';
import { ChatThrottlerGuard } from './chat-throttler.guard';
import { PesanDto } from './chat.dto';
import { ChatService, type MessageView } from './chat.service';

/** Chat Box: always the user's own thread (FR-CHAT-1, FR-SATKER-17). */
@Controller('chat')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Roles('pegawai', 'admin_satker')
  @Get()
  async index(
    @CurrentUser() user: User,
    @Query('after') after?: unknown,
  ): Promise<{ data: MessageView[] }> {
    const thread = await this.chat.ownThread(user);
    return { data: thread ? await this.chat.read(thread, user, after) : [] };
  }

  @Roles('pegawai', 'admin_satker')
  @UseGuards(ChatThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post()
  async store(@CurrentUser() user: User, @Body() dto: PesanDto): Promise<{ data: MessageView }> {
    return { data: await this.chat.send(user, null, dto.body) };
  }

  /** Every role: staff get the count of the shared inbox. */
  @Get('unread-count')
  async unreadCount(@CurrentUser() user: User): Promise<{ count: number }> {
    return { count: await this.chat.unreadCount(user) };
  }
}
