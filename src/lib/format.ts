/** e.g. "יום ג׳, 20 במאי, 09:00" — all dates in Hebrew, times 24h. */
export function formatDateTime(date: Date): string {
  return date.toLocaleString('he-IL', {
    weekday: 'short', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });
}
