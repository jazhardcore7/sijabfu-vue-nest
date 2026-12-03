import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, Roles } from '../common/decorators';
import { ROLE_LABELS, type Role } from '../common/domain';
import type { User } from '../generated/prisma/client';
import { ChatThrottlerGuard } from './chat-throttler.guard';
import { PesanDto } from './chat.dto';
import { ChatService, type MessageView, type ThreadItem } from './chat.service';

interface ThreadView {
  thread: { id: number; name: string; nip: string; roleLabel: string };
  data: MessageView[];
}

/** Messenger: every thread, for staff only. They reply but do not start threads (FR-CHAT-2, 3). */
@Roles('tim_jf', 'super_admin')
@Controller('messenger')
export class MessengerController {
  constructor(private readonly chat: ChatService) {}

  @Get()
  async index(): Promise<{ data: ThreadItem[] }> {
    return { data: await this.chat.inbox() };
  }

  @Get(':threadId')
  async show(
    @CurrentUser() user: User,
    @Param('threadId') threadId: string,
    @Query('after') after?: unknown,
  ): Promise<ThreadView> {
    const thread = await this.chat.findThread(threadId);
    const { name, nip, role } = thread.owner;
    return {
      thread: { id: thread.id, name, nip, roleLabel: ROLE_LABELS[role as Role] },
      data: await this.chat.read(thread, user, after),
    };
  }

  @UseGuards(ChatThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post(':threadId')
  async reply(
    @CurrentUser() user: User,
    @Param('threadId') threadId: string,
    @Body() dto: PesanDto,
  ): Promise<{ data: MessageView }> {
    const thread = await this.chat.findThread(threadId);
    return { data: await this.chat.send(user, thread, dto.body) };
  }
}
