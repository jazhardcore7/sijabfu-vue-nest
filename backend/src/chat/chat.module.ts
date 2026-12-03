import { Module } from '@nestjs/common';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { MessengerController } from './messenger.controller';

@Module({ controllers: [ChatController, MessengerController], providers: [ChatService] })
export class ChatModule {}
