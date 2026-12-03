import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { MessengerController } from './messenger.controller';

@Module({
  imports: [NotificationsModule],
  controllers: [ChatController, MessengerController],
  providers: [ChatService],
})
export class ChatModule {}
