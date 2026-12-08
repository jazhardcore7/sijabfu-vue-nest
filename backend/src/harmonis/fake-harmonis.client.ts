import type { HarmonisAngkaKredit, HarmonisClient } from './harmonis-client';

/**
 * FICTIONAL angka kredit by NIP, for the seeded pegawai. The new CPNS without satker
 * (200101152024121001) is not in Harmonis yet.
 */
export const FAKE_ANGKA_KREDIT: Readonly<Record<string, number>> = {
  '199505152020121002': 48.75, // Budi Pratama
  '199808182022032005': 31.5, // Siti Rahmawati
  '199606162021011003': 62.5, // Andi Wijaya
  '200001012024011001': 12.5, // Contoh Pegawai Fiktif Satu
  '200002022024012002': 118.25, // Contoh Pegawai Fiktif Dua
  '200003032024013003': 15, // Contoh Pegawai Provinsi Lain
  '199204122015032001': 142.5, // Dewi Lestari
  '199011072014031002': 165.75, // Rudi Hartono
  '199703222019121001': 87.25, // Fajar Nugroho
  '198805302011012003': 188, // Nur Aisyah
  '198602142009021001': 312.5, // Hendra Saputra
  '199508172018021001': 94.5, // Ahmad Fauzi
  '199112252014032002': 156.25, // Rina Marlina
  '198707092010031003': 176.5, // Bambang Setiawan
  '199810042021012001': 52, // Putu Ayu Wulandari
  '199306182017011002': 98.75, // Yusuf Maulana
  '199402282018031001': 79.5, // I Made Arya Wiguna
  '199607112019031002': 68.25, // Andi Muhammad Akbar
  '199001202013032004': 134, // Siti Nurhaliza Lubis
};

export class FakeHarmonisClient implements HarmonisClient {
  angkaKreditByNip(nip: string): Promise<HarmonisAngkaKredit | null> {
    const nilai = FAKE_ANGKA_KREDIT[nip];
    return Promise.resolve(nilai === undefined ? null : { nilai });
  }
}
