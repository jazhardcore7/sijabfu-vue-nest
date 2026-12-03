const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const toWib = (date: Date) => new Date(date.getTime() + 7 * 3_600_000);

/** "Kamis, 3 Des 2026 13:05" in Asia/Jakarta (UTC+7, no daylight saving). */
export function headerDatetime(now: Date): string {
  const wib = toWib(now);
  const time = wib.toISOString().slice(11, 16);
  return `${DAYS[wib.getUTCDay()]}, ${wib.getUTCDate()} ${MONTHS[wib.getUTCMonth()]} ${wib.getUTCFullYear()} ${time}`;
}

/** "03 Des 2026" in Asia/Jakarta, from an ISO date of the API. */
export function formatDate(iso: string): string {
  const wib = toWib(new Date(iso));
  const day = String(wib.getUTCDate()).padStart(2, '0');
  return `${day} ${MONTHS[wib.getUTCMonth()]} ${wib.getUTCFullYear()}`;
}

/** "03 Des 2026 12:12" in Asia/Jakarta. */
export function formatDateTime(iso: string): string {
  return `${formatDate(iso)} ${toWib(new Date(iso)).toISOString().slice(11, 16)}`;
}
