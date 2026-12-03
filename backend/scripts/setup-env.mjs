// Creates backend/.env from .env.example with a random SESSION_SECRET. An existing file is kept.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const target = new URL('../.env', import.meta.url);
if (existsSync(target)) {
  console.log('backend/.env already exists, kept as it is.');
} else {
  const example = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
  const secret = randomBytes(48).toString('base64url');
  writeFileSync(target, example.replace(/^SESSION_SECRET=.*$/m, `SESSION_SECRET=${secret}`));
  console.log('backend/.env created with a random SESSION_SECRET.');
}
