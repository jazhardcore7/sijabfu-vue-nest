import { UnprocessableEntityException } from '@nestjs/common';

/** 422 with the message shown at the form field: `{ message, errors: { field: [message] } }`. */
export function fieldError(field: string, message: string): UnprocessableEntityException {
  return new UnprocessableEntityException({ message, errors: { [field]: [message] } });
}
