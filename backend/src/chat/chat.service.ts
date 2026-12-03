import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { isStaff, ROLE_LABELS, type Role } from '../common/domain';
import { limitText } from '../common/limit-text';
import type { ChatMessage, ChatThread, User } from '../generated/prisma/client';
import { NotificationDispatcher } from '../notifications/notification-dispatcher';
import { PrismaService } from '../prisma/prisma.service';

export interface MessageView {
  id: number;
  body: string;
  /** Sent by the viewer; another staff member's message is not. */
  mine: boolean;
  sender: string;
  senderRole: string;
  createdAt: Date;
}

export interface ThreadItem {
  id: number;
  name: string;
  nip: string;
  role: Role;
  roleLabel: string;
  snippet: string;
  lastMessageAt: Date | null;
  unread: number;
}

export type ThreadWithOwner = ChatThread & { owner: User };

const SNIPPET_LENGTH = 80;

/**
 * Threads between one pegawai or Admin Satker (the owner) and the whole team (PRD 5.8). The caller
 * decides which thread the viewer may use.
 */
@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationDispatcher,
  ) {}

  ownThread(user: User): Promise<ChatThread | null> {
    return this.prisma.chatThread.findUnique({ where: { ownerId: user.id } });
  }

  async findThread(id: string): Promise<ThreadWithOwner> {
    const thread = /^\d{1,9}$/.test(id)
      ? await this.prisma.chatThread.findUnique({
          where: { id: Number(id) },
          include: { owner: true },
        })
      : null;
    if (!thread) throw new NotFoundException('Halaman tidak ditemukan.');
    return thread;
  }

  /** Messages after the id `after`, which the viewer has read with this. */
  async read(thread: ChatThread, viewer: User, after: unknown): Promise<MessageView[]> {
    const afterId = typeof after === 'string' && /^\d{1,9}$/.test(after) ? Number(after) : 0;
    const messages = await this.prisma.chatMessage.findMany({
      where: { threadId: thread.id, id: { gt: afterId } },
      include: { sender: true },
      orderBy: { id: 'asc' },
    });
    const last = messages.at(-1);
    if (last) {
      await this.prisma.chatMessage.updateMany({
        where: {
          threadId: thread.id,
          readAt: null,
          // A message that arrived after the query above is still unread
          id: { lte: last.id },
          senderId: isStaff(viewer.role) ? thread.ownerId : { not: thread.ownerId },
        },
        data: { readAt: new Date() },
      });
    }
    return messages.map((message) => toView(message, viewer));
  }

  /** `thread` is null for an owner, whose first message creates it (FR-CHAT-1). */
  async send(sender: User, thread: ChatThread | null, body: string): Promise<MessageView> {
    const message = await this.prisma.$transaction(async (tx) => {
      const { id: threadId } =
        thread ??
        (await tx.chatThread.upsert({
          where: { ownerId: sender.id },
          create: { ownerId: sender.id },
          update: {},
        }));
      const created = await tx.chatMessage.create({
        data: { threadId, senderId: sender.id, body },
      });
      await tx.chatThread.update({
        where: { id: threadId },
        data: { lastMessageAt: created.createdAt },
      });
      return created;
    });
    try {
      await this.notifications.chatMessage(message, sender);
    } catch (error) {
      // The message is saved: an error here would make the sender send it again
      this.logger.error(
        `Notification for chat message ${message.id} failed`,
        error instanceof Error ? error.stack : error,
      );
    }
    return toView({ ...message, sender }, sender);
  }

  /** Shared inbox of all staff, latest message first (FR-CHAT-2, FR-CHAT-3). */
  async inbox(): Promise<ThreadItem[]> {
    const threads = await this.prisma.chatThread.findMany({
      where: { lastMessageAt: { not: null } },
      include: { owner: true, messages: { orderBy: { id: 'desc' }, take: 1 } },
      orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
    });
    const unread = await this.unreadFromOwners();
    return threads.map(({ id, owner, messages, lastMessageAt }) => ({
      id,
      name: owner.name,
      nip: owner.nip,
      role: owner.role as Role,
      roleLabel: ROLE_LABELS[owner.role as Role],
      snippet: limitText(messages[0]?.body ?? '', SNIPPET_LENGTH),
      lastMessageAt,
      unread: unread.get(id) ?? 0,
    }));
  }

  /** Badge of the chat menu items (PRD 3.3). Staff share one count. */
  async unreadCount(user: User): Promise<number> {
    if (isStaff(user.role)) {
      return [...(await this.unreadFromOwners()).values()].reduce((sum, count) => sum + count, 0);
    }
    return this.prisma.chatMessage.count({
      where: { readAt: null, thread: { ownerId: user.id }, senderId: { not: user.id } },
    });
  }

  /** Messages of owners that no staff member has read, per thread. */
  private async unreadFromOwners(): Promise<Map<number, number>> {
    const groups = await this.prisma.chatMessage.groupBy({
      by: ['threadId', 'senderId'],
      where: { readAt: null },
      _count: true,
    });
    const threads = await this.prisma.chatThread.findMany({
      where: { id: { in: groups.map(({ threadId }) => threadId) } },
      select: { id: true, ownerId: true },
    });
    const owners = new Map(threads.map(({ id, ownerId }) => [id, ownerId]));
    return new Map(
      groups
        .filter(({ threadId, senderId }) => owners.get(threadId) === senderId)
        .map(({ threadId, _count }) => [threadId, _count]),
    );
  }
}

function toView(message: ChatMessage & { sender: User }, viewer: User): MessageView {
  return {
    id: message.id,
    body: message.body,
    mine: message.senderId === viewer.id,
    sender: message.sender.name,
    senderRole: ROLE_LABELS[message.sender.role as Role],
    createdAt: message.createdAt,
  };
}
