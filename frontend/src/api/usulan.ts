export type StatusKey = 'verifikasi' | 'perbaikan' | 'disetujui' | 'ditetapkan' | 'selesai';

export interface UsulanFormValues {
  nomorSurat: string;
  halSurat: string;
  satuanKerja: string;
  jabatanFungsional: string;
  jenisUsulan: string;
}

/** Form data of a proposal, shared by Pengajuan (pegawai) and the Admin Satker pages. */
export interface UsulanFormData {
  usulan: {
    statusKey: StatusKey | null;
    statusLabel: string;
    catatan: string | null;
    namaLengkap: string;
    jabatanFungsional: string;
    jenisUsulan: string;
  } | null;
  /** Null when read-only. */
  form: UsulanFormValues | null;
  identity: { name: string; nip: string; email: string; jabatan: string | null };
  /** Null when this user may not open the files. */
  berkas:
    | {
        key: string;
        label: string;
        file: {
          id: number;
          originalName: string;
          perluPerbaikan: boolean;
          catatan: string | null;
        } | null;
      }[]
    | null;
  jabatanFungsionalList: string[];
  jenisUsulanList: string[];
  maxMb: number;
}

/** GET pengajuan/baru (a new proposal) and GET pengajuan/:id */
export interface PengajuanData extends UsulanFormData {
  /** Null for a new proposal. */
  id: number | null;
  submittedByOther: boolean;
}

/** GET pengajuan: own proposals; a pegawai may have many at once (FR-PU-6). */
export interface PengajuanListData {
  data: {
    id: number;
    statusKey: StatusKey | null;
    statusLabel: string;
    jabatanFungsional: string;
    jenisUsulan: string;
    nomorSurat: string;
    updatedAt: string;
    editable: boolean;
    submittedByOther: boolean;
  }[];
  /** Only Pegawai Pusat start new proposals. */
  canCreate: boolean;
}

export interface TrackerData {
  usulan: {
    id: number;
    statusKey: StatusKey;
    statusLabel: string;
    hasilVerifikasi: 'ms' | 'tms' | null;
    catatan: string | null;
    namaLengkap: string;
    nip: string;
    email: string;
    jabatanFungsional: string;
    jenisUsulan: string;
    satuanKerja: string;
    nomorSurat: string;
    halSurat: string;
    submittedAt: string;
    diajukanOleh: string;
  };
  progress: number;
  stages: {
    key: StatusKey;
    label: string;
    desc: string;
    state: 'done' | 'active' | 'perbaikan' | 'pending';
  }[];
  flaggedBerkas: { label: string; catatan: string | null }[];
  surat: { uploaded: boolean } | null;
  sertifikat: { uploaded: boolean; hasilUkom: string | null } | null;
  logs: {
    id: number;
    from: string | null;
    to: string;
    toStatus: StatusKey;
    actorRole: string;
    catatan: string | null;
    createdAt: string;
  }[];
}

/** GET pelacakan: every sent proposal, newest sent first. */
export interface PelacakanListData {
  data: {
    id: number;
    statusKey: StatusKey;
    statusLabel: string;
    progress: number;
    jabatanFungsional: string;
    jenisUsulan: string;
    nomorSurat: string;
    submittedAt: string;
    diajukanSendiri: boolean;
  }[];
  /** Own unsent drafts. */
  draf: number;
  canSubmit: boolean;
}

/** GET pelacakan/:id */
export interface PelacakanData {
  detail: TrackerData;
  canFix: boolean;
}

/** GET files/:type/:id (FR-PS-6) and GET regulasi/:id/file (FR-REG-1) */
export function fileUrl(
  type: 'berkas' | 'surat' | 'sertifikat' | 'regulasi',
  id: number,
  mode: 'preview' | 'download',
): string {
  const path = type === 'regulasi' ? `regulasi/${id}/file` : `files/${type}/${id}`;
  return `/api/${path}?mode=${mode}`;
}
