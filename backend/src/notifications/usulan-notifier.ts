import { Injectable } from '@nestjs/common';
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

/** Sends nothing. Recipients and texts (FR-NOT-1, FR-SATKER-16) are built in Phase 8. */
@Injectable()
export class NoopUsulanNotifier extends UsulanNotifier {
  async usulanTransition(): Promise<void> {}
}
