import { Module } from '@nestjs/common';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

/** Daftar User and Tambah User, for Super Admin. */
@Module({
  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}
