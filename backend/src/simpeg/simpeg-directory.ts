/** Employee data from SIMPEG/SIASN. Missing or empty values never overwrite stored ones. */
export interface SimpegPerson {
  name?: string | null;
  jabatan?: string | null;
  unitKerja?: string | null;
  satkerTipe?: string | null;
  satkerKode?: string | null;
  provinsiKode?: string | null;
}

/** Adapter for SIMPEG/SIASN (FR-PU-1). Only the "fake" driver exists (PRD 13.1). */
export interface SimpegDirectory {
  /** Null when the NIP is unknown. Rejects when the service cannot be reached. */
  findByNip(nip: string): Promise<SimpegPerson | null>;
}
