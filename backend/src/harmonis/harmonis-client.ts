/** Angka kredit of one pegawai in Harmonis. */
export interface HarmonisAngkaKredit {
  nilai: number;
}

/** Adapter for Harmonis. Only the "fake" driver exists, as for SIMPEG (PRD 13.1). */
export interface HarmonisClient {
  /** Null when the NIP is unknown. Rejects when the service cannot be reached. */
  angkaKreditByNip(nip: string): Promise<HarmonisAngkaKredit | null>;
}
