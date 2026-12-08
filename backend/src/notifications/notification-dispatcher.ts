import { Injectable } from '@nestjs/common';
import type { Role } from '../common/domain';
import { limitText } from '../common/limit-text';
import type { ChatMessage, LaporanAngkaKredit, User, Usulan } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { statusText, type NotificationText } from './status-text';
import { UsulanNotifier, type UsulanEvent } from './usulan-notifier';

/**
 * Who gets a notification, with which text and link (FR-NOT-1, FR-SATKER-16). Call it after the
 * commit, never inside a transaction. A query that finds each user once and one insert for all of
 * them give every recipient exactly one notification, or nobody any.
 */
@Injectable()
export class NotificationDispatcher extends UsulanNotifier {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async usulanTransition(
    event: UsulanEvent,
    usulan: Usulan,
    catatan: string | null,
  ): Promise<void> {
    if (event === 'submit' || event === 'resubmit') {
      const again = event === 'resubmit';
      await this.save(await this.timJf(), 'usulan', event, { usulanId: usulan.id }, () => ({
        judul: again ? 'Usulan dikirim ulang' : 'Usulan baru masuk',
        pesan: `${usulan.namaLengkap} (${usulan.jabatanFungsional}) ${
          again ? 'mengirim ulang usulan setelah perbaikan.' : 'mengirim usulan baru.'
        }`,
        url: `/verifikasi/${usulan.id}`,
      }));
      return;
    }

    const recipients = await this.prisma.user.findMany({
      where: { id: { in: [usulan.userId, usulan.submittedById] } },
    });
    const data = { usulanId: usulan.id, statusKey: usulan.statusKey };
    await this.save(recipients, 'status', event, data, (recipient) => {
      const text = statusText(event, usulan, recipient);
      return catatan ? { ...text, pesan: `${text.pesan} Catatan: ${catatan}` } : text;
    });
  }

  /** The result of a review of a yearly angka kredit report, for the pegawai. */
  async laporanReview(laporan: LaporanAngkaKredit): Promise<void> {
    const recipients = await this.prisma.user.findMany({ where: { id: laporan.userId } });
    const diterima = laporan.status === 'diterima';
    const data = { laporanId: laporan.id, tahun: laporan.tahun, status: laporan.status };
    await this.save(
      recipients,
      'angka_kredit',
      diterima ? 'laporanDiterima' : 'laporanPerbaikan',
      data,
      () => ({
        judul: diterima ? 'Laporan angka kredit diterima' : 'Laporan angka kredit perlu perbaikan',
        pesan: diterima
          ? `Laporan angka kredit tahun ${laporan.tahun} Anda telah diterima.`
          : `Laporan angka kredit tahun ${laporan.tahun} Anda perlu perbaikan. Catatan: ${laporan.reviewCatatan}`,
        url: '/pelaporan-angka-kredit',
      }),
    );
  }

  /** A message of the thread owner goes to the team, any other one to the owner. */
  async chatMessage(message: ChatMessage, sender: User): Promise<void> {
    const { ownerId } = await this.prisma.chatThread.findUniqueOrThrow({
      where: { id: message.threadId },
    });
    const fromOwner = sender.id === ownerId;
    const recipients = fromOwner
      ? await this.timJf()
      : await this.prisma.user.findMany({ where: { id: ownerId } });
    const data = { threadId: message.threadId, chatMessageId: message.id };
    await this.save(recipients, 'chat', 'chat', data, () => ({
      judul: `Pesan baru dari ${sender.name}`,
      pesan: limitText(message.body, 120),
      url: fromOwner ? `/messenger/${message.threadId}` : '/chat',
    }));
  }

  private timJf(): Promise<User[]> {
    return this.prisma.user.findMany({
      where: { role: 'tim_jf' satisfies Role, isActive: true },
    });
  }

  private async save(
    recipients: User[],
    kategori: string,
    event: string,
    data: object,
    text: (recipient: User) => NotificationText,
  ): Promise<void> {
    await this.prisma.notification.createMany({
      data: recipients.map((recipient) => ({
        userId: recipient.id,
        kategori,
        event,
        data: JSON.stringify(data),
        ...text(recipient),
      })),
    });
  }
}
