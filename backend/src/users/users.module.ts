import { Module } from '@nestjs/common';
import { SsoModule } from '../sso/sso.module';
import { SsoSyncController } from './sso-sync.controller';
import { SsoSyncService } from './sso-sync.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

/** Daftar User and Sinkronisasi Data SSO, for Super Admin. */
@Module({
  imports: [SsoModule],
  controllers: [UsersController, SsoSyncController],
  providers: [UsersService, SsoSyncService],
})
export class UsersModule {}
