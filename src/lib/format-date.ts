const LOCALE = 'en-MY';

/** "15 Mar 2024" */
export function formatDate(iso: string): string {
  return new Date(iso + 'T00:00:00').toLocaleDateString(LOCALE, {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

/** "Fri, 15 Mar 2024" */
export function formatDateWithWeekday(iso: string): string {
  return new Date(iso + 'T00:00:00').toLocaleDateString(LOCALE, {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  });
}

/** "Friday, 15 March 2024" */
export function formatDateLong(iso: string): string {
  return new Date(iso + 'T00:00:00').toLocaleDateString(LOCALE, {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}
