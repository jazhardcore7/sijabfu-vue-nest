import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser, Roles } from '../common/decorators';
import { ROLE_LABELS, SATKER_LABELS, type Role, type SatkerTipe } from '../common/domain';
import type { User } from '../generated/prisma/client';
import { CreateUserDto, UserDto } from './user.dto';
import { UsersService, type UserList } from './users.service';

/** Daftar User (FR-USR-1) and Tambah User (FR-USR-2). */
@Roles('super_admin')
@Controller('admin/users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  index(@Query() query: Record<string, unknown>): Promise<UserList> {
    return this.users.list(query);
  }

  @Post()
  async create(@Body() dto: CreateUserDto): Promise<{ message: string; id: number }> {
    const user = await this.users.create(dto);
    return {
      id: user.id,
      message: `User ${user.name} (${ROLE_LABELS[user.role as Role]}) ditambahkan. Akun ini masuk lewat SSO dengan NIP ${user.nip}.`,
    };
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
