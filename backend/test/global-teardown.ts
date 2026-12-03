import { rmSync } from 'node:fs';

export default function globalTeardown(): void {
  const dir = process.env.SIJABFU_TEST_DIR;
  if (dir) rmSync(dir, { recursive: true, force: true });
}
