import { UnprocessableEntityException, ValidationPipe } from '@nestjs/common';

/** Drops unknown fields and answers 422 with one message list per field. */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    transform: true,
    exceptionFactory: (failures) => {
      const errors = Object.fromEntries(
        failures.map((f) => [f.property, [...new Set(Object.values(f.constraints ?? {}))]]),
      );
      return new UnprocessableEntityException({
        message: Object.values(errors).flat()[0] ?? 'Data tidak valid.',
        errors,
      });
    },
  });
}
