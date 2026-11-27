/** Formats a date as `HH:MM` in 24-hour local time, zero-padded. */
export function formatTimeHm(date: Date): string {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

/** Formats a date as `YYYY-MM-DD` in local time, zero-padded. */
export function formatDateYmd(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Today's local date as `YYYY-MM-DD`. */
export function todayYmd(): string {
  return formatDateYmd(new Date());
}

/**
 * Formats a `YYYY-MM-DD` day in words, e.g. `Sunday, 9 November 2026`, in the
 * given locale (the system locale by default).
 *
 * The day is read as a local date. `new Date("2026-11-09")` would parse as UTC
 * midnight and show the day before on any machine west of UTC.
 */
export function formatDateLong(ymd: string, locale?: string): string {
  const [year, month, day] = ymd.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}

/** The year of a `YYYY-MM-DD` day. */
export function yearOf(ymd: string): number {
  return Number(ymd.split("-")[0]);
}

/** The month (1–12) of a `YYYY-MM-DD` day. */
export function monthOf(ymd: string): number {
  return Number(ymd.split("-")[1]);
}

/** The day of the month of a `YYYY-MM-DD` day. */
export function dayNumber(ymd: string): number {
  return Number(ymd.split("-")[2]);
}

/** The English month name for a 1–12 month number. */
export function monthNameEn(month: number): string {
  return [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ][month - 1];
}

/** The short weekday (`Sun`–`Sat`) of a `YYYY-MM-DD` day in the given locale. */
export function weekdayShort(ymd: string, locale?: string): string {
  const [year, month, day] = ymd.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, { weekday: "short" }).format(
    new Date(year, month - 1, day),
  );
}

/**
 * The newest day in a list of `YYYY-MM-DD` names, or `null` for an empty list.
 * The names compare as strings because a zero-padded day name sorts as its date
 * does, so the answer does not depend on the list arriving sorted.
 */
export function latestDay(days: string[]): string | null {
  let newest: string | null = null;
  for (const ymd of days) {
    if (newest === null || ymd > newest) {
      newest = ymd;
    }
  }
  return newest;
}
