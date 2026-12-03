import { FAKE_DIRECTORY } from '../sso/fake-directory';
import type { SimpegDirectory, SimpegPerson } from './simpeg-directory';

/** Reads the same fictional directory as the fake SSO (FR-USR-3). */
export class FakeSimpegDirectory implements SimpegDirectory {
  findByNip(nip: string): Promise<SimpegPerson | null> {
    return Promise.resolve(FAKE_DIRECTORY.find((person) => person.nip === nip) ?? null);
  }
}
