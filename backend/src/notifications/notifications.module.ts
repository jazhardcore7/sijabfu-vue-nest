import { Module } from '@nestjs/common';
import { NotificationDispatcher } from './notification-dispatcher';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { UsulanNotifier } from './usulan-notifier';

@Module({
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    NotificationDispatcher,
    { provide: UsulanNotifier, useExisting: NotificationDispatcher },
  ],
  exports: [NotificationDispatcher, NotificationsService, UsulanNotifier],
})
export class NotificationsModule {}
