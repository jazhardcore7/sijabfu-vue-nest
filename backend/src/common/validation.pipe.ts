import { UnprocessableEntityException, ValidationPipe, type ValidationError } from '@nestjs/common';

/** Drops unknown fields and answers 422 with one message list per field (`list.0.name` when nested). */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    transform: true,
    exceptionFactory: (failures) => {
      const errors = Object.fromEntries(fieldMessages(failures));
      return new UnprocessableEntityException({
        message: Object.values(errors).flat()[0] ?? 'Data tidak valid.',
        errors,
      });
    },
  });
}

function fieldMessages(failures: ValidationError[], parent = ''): [string, string[]][] {
  return failures.flatMap(({ property, constraints, children }) => {
    const own: [string, string[]][] = constraints
      ? [[parent + property, [...new Set(Object.values(constraints))]]]
      : [];
    return [...own, ...fieldMessages(children ?? [], `${parent}${property}.`)];
  });
}
