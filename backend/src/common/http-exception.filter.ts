import {
  Catch,
  HttpException,
  Logger,
  NotFoundException,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Response } from 'express';

interface ErrorBody {
  message: string;
  errors?: Record<string, string[]>;
}

/** One error shape for the whole API (PRD 7). Never returns stack traces. */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    if (!(exception instanceof HttpException)) {
      this.logger.error(exception instanceof Error ? exception.stack : exception);
      response.status(500).json({ message: 'Terjadi kesalahan pada server.' });
      return;
    }
    response.status(exception.getStatus()).json(this.body(exception));
  }

  private body(exception: HttpException): ErrorBody {
    // Raised by the framework, with English text: unknown route, malformed request
    if (exception instanceof NotFoundException && exception.message.startsWith('Cannot ')) {
      return { message: 'Halaman tidak ditemukan.' };
    }
    if (exception.getStatus() === 400) return { message: 'Permintaan tidak valid.' };

    const body = exception.getResponse();
    const errors = typeof body === 'object' && 'errors' in body ? body.errors : undefined;
    return {
      message: exception.message,
      ...(errors ? { errors: errors as ErrorBody['errors'] } : {}),
    };
  }
}
