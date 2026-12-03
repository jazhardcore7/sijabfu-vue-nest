import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

interface Anggota {
  id: number;
  name: string;
  nip: string;
  jabatan: string | null;
  bidang: string | null;
}

const FIELDS = { id: true, name: true, nip: true, jabatan: true, bidang: true } as const;
const ANGGOTA = { role: 'tim_jf', isActive: true } as const;

/** Profiles of the team, for every role (FR-TK-1). */
@Controller('tim-kerja')
export class TimKerjaController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async index(): Promise<{ data: Anggota[] }> {
    const data = await this.prisma.user.findMany({
      where: ANGGOTA,
      select: FIELDS,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return { data };
  }

  @Get(':id')
  async show(@Param('id') id: string): Promise<{ data: Anggota & { kontak: string } }> {
    const user = /^\d{1,9}$/.test(id)
      ? await this.prisma.user.findFirst({
          where: { id: Number(id), ...ANGGOTA },
          select: { ...FIELDS, kontak: true, email: true },
        })
      : null;
    if (!user) throw new NotFoundException('Halaman tidak ditemukan.');
    const { email, kontak, ...anggota } = user;
    return { data: { ...anggota, kontak: kontak || email } };
  }
}
