import { createReadStream } from 'node:fs';
import { applyDecorators, Header, StreamableFile } from '@nestjs/common';
import { contentDisposition } from './content-disposition';

/** Headers of a route that returns pdfResponse(). */
export const PrivatePdf = () =>
  applyDecorators(
    Header('X-Content-Type-Options', 'nosniff'),
    Header('Cache-Control', 'private, no-store'),
  );

/** A file found by FileStorage: inline for `?mode=preview`, otherwise a download. */
export function pdfResponse(
  stored: { path: string; size: number },
  mode: string | undefined,
  name: string,
): StreamableFile {
  return new StreamableFile(createReadStream(stored.path), {
    type: 'application/pdf',
    length: stored.size,
    disposition: contentDisposition(mode === 'preview' ? 'inline' : 'attachment', name),
  });
}
