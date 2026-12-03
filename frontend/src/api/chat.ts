import type { Role } from '../stores/auth';

export interface ChatMessage {
  id: number;
  /** Plain text: never use v-html for it (FR-CHAT-4). */
  body: string;
  mine: boolean;
  sender: string;
  senderRole: string;
  createdAt: string;
}

/** GET chat */
export interface ChatData {
  data: ChatMessage[];
}

/** GET messenger/:threadId */
export interface ThreadData extends ChatData {
  thread: { id: number; name: string; nip: string; roleLabel: string };
}

/** GET messenger */
export interface InboxData {
  data: {
    id: number;
    name: string;
    nip: string;
    role: Role;
    roleLabel: string;
    snippet: string;
    lastMessageAt: string;
    unread: number;
  }[];
}
