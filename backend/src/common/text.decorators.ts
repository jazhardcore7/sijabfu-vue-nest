import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsOptional, Length, MaxLength, type ValidationArguments } from 'class-validator';

const trim = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value,
);

/** Trimmed text that must be filled in. */
export function RequiredText(label: string, max: number) {
  return applyDecorators(
    trim,
    Length(1, max, {
      message: ({ value }: ValidationArguments) =>
        typeof value === 'string' && value !== ''
          ? `${label} maksimal ${max} karakter.`
          : `${label} wajib diisi.`,
    }),
  );
}

/** Trimmed text that may be missing, null or empty. */
export function OptionalText(label: string, max: number) {
  return applyDecorators(
    trim,
    IsOptional(),
    MaxLength(max, { message: `${label} maksimal ${max} karakter.` }),
  );
}
