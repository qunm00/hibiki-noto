import { dayNumber, monthNameEn, monthOf, weekdayShort, yearOf } from "./dateTime";

export type NoteDay = { ymd: string; day: number; weekday: string };
export type NoteMonth = { month: number; name: string; days: NoteDay[] };
export type NoteYear = { year: number; months: NoteMonth[] };

/** Groups a flat day list into a year → month → day tree, newest first at every level. */
export function groupNotes(days: string[]): NoteYear[] {
  const years = new Map<number, Map<number, NoteDay[]>>();
  for (const ymd of days) {
    const year = yearOf(ymd);
    const month = monthOf(ymd);
    const day: NoteDay = { ymd, day: dayNumber(ymd), weekday: weekdayShort(ymd) };
    let months = years.get(year);
    if (!months) {
      months = new Map();
      years.set(year, months);
    }
    let list = months.get(month);
    if (!list) {
      list = [];
      months.set(month, list);
    }
    list.push(day);
  }

  return [...years.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, months]) => ({
      year,
      months: [...months.entries()]
        .sort((a, b) => b[0] - a[0])
        .map(([month, list]) => ({
          month,
          name: monthNameEn(month),
          days: list.sort((a, b) => b.day - a.day),
        })),
    }));
}
