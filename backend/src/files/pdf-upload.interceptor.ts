import {
  BadRequestException,
  createParamDecorator,
  UnprocessableEntityException,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { Response } from 'express';
import multer, { MulterError } from 'multer';
import type { Observable } from 'rxjs';
import { fieldError } from '../common/errors';
import type { AppRequest } from '../common/http-types';

const PDF_MIME = 'application/pdf';

/** A checked PDF, still in memory: nothing is on disk until FileStorage.save(). */
export interface PdfUpload {
  content: Buffer;
  originalName: string;
  mime: typeof PDF_MIME;
}

export type PdfUploads = Record<string, PdfUpload>;

type UploadRequest = AppRequest & { pdfUploads?: PdfUploads };

/** The files PdfUploadInterceptor accepted, by field name (`berkas.skp`). */
export const UploadedPdfs = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const { pdfUploads } = context.switchToHttp().getRequest<UploadRequest>();
  if (!pdfUploads) throw new Error('@UploadedPdfs() needs PdfUploadInterceptor');
  return pdfUploads;
});

/**
 * Reads a multipart body (PRD 9): PDF only, by extension, MIME type and `%PDF-` header, with a size
 * limit. A refused file gives a 422 at its own field. Fields that are not listed are ignored.
 * Guards run first, so a refused user's files are not read.
 */
export class PdfUploadInterceptor implements NestInterceptor {
  private readonly read: ReturnType<multer.Multer['any']>;

  /**
   * `fields` in error notation: `berkas.skp` is sent as `berkas[skp]`. `label` names the document in
   * the messages.
   */
  constructor(
    fields: string[],
    private readonly maxMb: number,
    private readonly label = 'berkas',
  ) {
    this.read = multer({
      storage: multer.memoryStorage(),
      defParamCharset: 'utf8',
      limits: {
        fileSize: maxMb * 1024 * 1024,
        files: fields.length,
        fields: 20,
        fieldSize: 64 * 1024,
      },
      fileFilter: (_request, file, done) => done(null, fields.includes(fieldName(file.fieldname))),
    }).any();
  }

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const http = context.switchToHttp();
    const request = http.getRequest<UploadRequest>();
    await this.parse(request, http.getResponse<Response>());

    const uploads: PdfUploads = {};
    const errors: Record<string, string[]> = {};
    const notPdf = `${this.label[0].toUpperCase()}${this.label.slice(1)} harus berformat PDF.`;
    for (const file of (request.files ?? []) as Express.Multer.File[]) {
      const field = fieldName(file.fieldname);
      if (isPdf(file)) {
        uploads[field] = {
          content: file.buffer,
          originalName: file.originalname,
          mime: PDF_MIME,
        };
      } else {
        errors[field] = [notPdf];
      }
    }
    if (Object.keys(errors).length > 0) {
      throw new UnprocessableEntityException({ message: notPdf, errors });
    }

    request.pdfUploads = uploads;
    return next.handle();
  }

  private parse(request: UploadRequest, response: Response): Promise<void> {
    return new Promise((resolve, reject) => {
      this.read(request, response, (error: unknown) => {
        if (!error) return resolve();
        if (error instanceof MulterError && error.code === 'LIMIT_FILE_SIZE' && error.field) {
          const message = `Ukuran ${this.label} maksimal ${this.maxMb} MB.`;
          return reject(fieldError(fieldName(error.field), message));
        }
        // Too many parts, or a broken or interrupted multipart body
        reject(new BadRequestException());
      });
    });
  }
}

function fieldName(multipartName: string): string {
  return multipartName.replace(/\[([^\]]*)\]/g, '.$1');
}

function isPdf(file: Express.Multer.File): boolean {
  return (
    file.originalname.toLowerCase().endsWith('.pdf') &&
    file.mimetype === PDF_MIME &&
    file.buffer.subarray(0, 5).toString('latin1') === '%PDF-'
  );
}
