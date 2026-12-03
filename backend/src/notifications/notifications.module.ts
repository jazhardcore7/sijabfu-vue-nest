import { Module } from '@nestjs/common';
import { NoopUsulanNotifier, UsulanNotifier } from './usulan-notifier';

@Module({
  providers: [{ provide: UsulanNotifier, useClass: NoopUsulanNotifier }],
  exports: [UsulanNotifier],
})
export class NotificationsModule {}
