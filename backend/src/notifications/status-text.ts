import { statusLabel } from '../common/domain';
import type { User, Usulan } from '../generated/prisma/client';
import type { UsulanEvent } from './usulan-notifier';

export interface NotificationText {
  judul: string;
  pesan: string;
  /** Path inside this app. */
  url: string;
}

/** Text and link of a status change for one recipient (FR-SATKER-16). */
export function statusText(event: UsulanEvent, usulan: Usulan, recipient: User): NotificationText {
  const forAdmin = recipient.role === 'admin_satker';
  const fix = usulan.statusKey === 'perbaikan';
  const self = usulan.userId === usulan.submittedById;
  // Straight to this proposal: a pegawai may have many (FR-PU-6)
  const url = forAdmin
    ? `/satker/${fix ? 'pengajuan' : 'pelacakan'}/${usulan.id}`
    : `/${fix && self ? 'pengajuan' : 'pelacakan-status'}/${usulan.id}`;
  const whose = forAdmin ? usulan.namaLengkap : 'Anda';

  switch (event) {
    case 'decide':
      return fix
        ? {
            judul: 'Usulan perlu perbaikan (TMS)',
            pesan: `Berkas usulan ${whose} dinyatakan TMS. ${
              forAdmin || self
                ? 'Silakan perbaiki dan kirim ulang.'
                : 'Admin Satuan Kerja akan memperbaiki dan mengirim ulang.'
            }`,
            url,
          }
        : {
            judul: 'Usulan disetujui (MS)',
            pesan: `Berkas usulan ${whose} dinyatakan Memenuhi Syarat.`,
            url,
          };
    case 'issueSurat':
      return {
        judul: 'Surat usulan telah terbit',
        pesan: `Surat usulan UKOM ${whose} dapat diunduh di Pelacakan Status.`,
        url,
      };
    case 'complete':
      return {
        judul: 'Sertifikat UKOM telah diunggah',
        pesan: `Sertifikat UKOM ${whose} dapat diunduh di Pelacakan Status.`,
        url,
      };
    default:
      return {
        judul: 'Status usulan diubah',
        pesan: `Status usulan ${whose} dikembalikan ke ${statusLabel(usulan.statusKey)}.`,
        url,
      };
  }
}
