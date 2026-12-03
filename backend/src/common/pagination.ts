export const PER_PAGE = 15;

/** Lists return `{ data, meta }` (PRD 7). */
export interface PageMeta {
  page: number;
  perPage: number;
  total: number;
}

/** An unknown page gives the first one, a page past the end the last one. */
export function pageMeta(requested: unknown, total: number): PageMeta {
  const page = typeof requested === 'string' && /^\d{1,9}$/.test(requested) ? Number(requested) : 1;
  const last = Math.max(1, Math.ceil(total / PER_PAGE));
  return { page: Math.min(Math.max(1, page), last), perPage: PER_PAGE, total };
}
