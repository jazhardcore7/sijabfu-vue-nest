import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { CurrentUser, Roles } from '../common/decorators';
import { ROLE_LABELS, SATKER_LABELS, type Role, type SatkerTipe } from '../common/domain';
import type { User } from '../generated/prisma/client';
import { UserDto } from './user.dto';
import { UsersService, type UserList } from './users.service';

/** Daftar User (FR-USR-1). */
@Roles('super_admin')
@Controller('admin/users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  index(@Query() query: Record<string, unknown>): Promise<UserList> {
    return this.users.list(query);
  }

  @Patch(':id')
  async update(
    @CurrentUser() actor: User,
    @Param('id') id: string,
    @Body() dto: UserDto,
  ): Promise<{ message: string }> {
    const user = await this.users.update(id, dto, actor);
    const role = ROLE_LABELS[user.role as Role];
    const satker = SATKER_LABELS[user.satkerTipe as SatkerTipe] ?? 'belum diisi';
    return {
      message: `Data ${user.name} diperbarui: ${role}, ${user.isActive ? 'aktif' : 'nonaktif'}, satker ${satker}.`,
    };
  }
}
