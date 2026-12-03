const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** "Kamis, 3 Des 2026 13:05" in Asia/Jakarta (UTC+7, no daylight saving). */
export function headerDatetime(now: Date): string {
  const wib = new Date(now.getTime() + 7 * 3_600_000);
  const time = wib.toISOString().slice(11, 16);
  return `${DAYS[wib.getUTCDay()]}, ${wib.getUTCDate()} ${MONTHS[wib.getUTCMonth()]} ${wib.getUTCFullYear()} ${time}`;
}
