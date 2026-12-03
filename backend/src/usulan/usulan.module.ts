import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { UsulanStateMachine } from './usulan-state-machine';
import { UsulanPolicy } from './usulan.policy';

@Module({
  imports: [NotificationsModule],
  providers: [UsulanPolicy, UsulanStateMachine],
  exports: [UsulanPolicy, UsulanStateMachine],
})
export class UsulanModule {}
