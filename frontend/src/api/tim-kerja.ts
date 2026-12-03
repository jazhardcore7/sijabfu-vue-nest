export interface Anggota {
  id: number;
  name: string;
  nip: string;
  jabatan: string | null;
  bidang: string | null;
}

/** GET tim-kerja */
export interface TimKerjaData {
  data: Anggota[];
}

/** GET tim-kerja/:id */
export interface ProfileData {
  data: Anggota & { kontak: string };
}

/** First letters of the first two words, without the titles after a comma. */
export function initials(name: string): string {
  return name
    .replace(/,.*$/, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...word][0].toUpperCase())
    .join('');
}
