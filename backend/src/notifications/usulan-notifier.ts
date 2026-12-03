import type { Usulan } from '../generated/prisma/client';

export type UsulanEvent = 'submit' | 'resubmit' | 'decide' | 'issueSurat' | 'complete' | 'rollback';

/** Told about every saved status change, after its transaction has committed (PRD 4). */
export abstract class UsulanNotifier {
  /** `usulan` is the row after the change; `catatan` is the note of this change only. */
  abstract usulanTransition(
    event: UsulanEvent,
    usulan: Usulan,
    catatan: string | null,
  ): Promise<void>;
}
