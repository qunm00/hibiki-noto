import { dayNumber, monthNameEn, monthOf, weekdayShort, yearOf } from "./dateTime";

export type NoteDay = { ymd: string; day: number; weekday: string };
export type NoteMonth = { month: number; name: string; days: NoteDay[] };
export type NoteYear = { year: number; months: NoteMonth[] };

/**
 * One rendered sidebar line. `depth` is the indent level: 0 for a year, 1 for a
 * month, 2 for a day.
 */
export type SidebarRow =
  | { kind: "year"; key: string; depth: 0; label: string }
  | { kind: "month"; key: string; depth: 1; label: string }
  | { kind: "day"; key: string; depth: 2; label: string; ymd: string };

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

/**
 * Flattens the tree into display-order rows, leaving out the children of a
 * collapsed group. The result is one line per visible node, so the sidebar can
 * render a single list instead of nesting containers three deep.
 */
export function sidebarRows(
  tree: NoteYear[],
  expanded: ReadonlySet<string>,
): SidebarRow[] {
  const rows: SidebarRow[] = [];
  for (const year of tree) {
    const yearKey = String(year.year);
    rows.push({ kind: "year", key: yearKey, depth: 0, label: yearKey });
    if (!expanded.has(yearKey)) {
      continue;
    }
    for (const month of year.months) {
      const monthKey = `${yearKey}-${String(month.month).padStart(2, "0")}`;
      rows.push({ kind: "month", key: monthKey, depth: 1, label: month.name });
      if (!expanded.has(monthKey)) {
        continue;
      }
      for (const day of month.days) {
        rows.push({
          kind: "day",
          key: day.ymd,
          depth: 2,
          label: `${day.weekday} ${String(day.day).padStart(2, "0")}`,
          ymd: day.ymd,
        });
      }
    }
  }
  return rows;
}
