import { describe, expect, it } from "vitest";
import { weekdayShort } from "./dateTime";
import { groupNotes, sidebarRows } from "./noteTree";

describe("groupNotes", () => {
  it("groups years, months, and days newest first", () => {
    const tree = groupNotes(["2026-11-09", "2025-12-31", "2026-11-08", "2026-10-01"]);
    expect(tree.map((y) => y.year)).toEqual([2026, 2025]);
    expect(tree[0].months.map((m) => m.name)).toEqual(["November", "October"]);
    expect(tree[0].months[0].days.map((d) => d.ymd)).toEqual([
      "2026-11-09",
      "2026-11-08",
    ]);
    expect(tree[0].months[0].days[0]).toEqual({
      ymd: "2026-11-09",
      day: 9,
      // The weekday is the system-locale short form, so assert it equals the
      // same helper groupNotes uses rather than a hardcoded English string.
      weekday: weekdayShort("2026-11-09"),
    });
  });
});

describe("sidebarRows", () => {
  const tree = groupNotes(["2026-11-09", "2026-11-08", "2026-10-01", "2025-12-31"]);

  it("lists every year at depth 0 when nothing is expanded", () => {
    expect(sidebarRows(tree, new Set())).toEqual([
      { kind: "year", key: "2026", depth: 0, label: "2026" },
      { kind: "year", key: "2025", depth: 0, label: "2025" },
    ]);
  });

  it("lists months at depth 1 under an expanded year only", () => {
    expect(sidebarRows(tree, new Set(["2026"]))).toEqual([
      { kind: "year", key: "2026", depth: 0, label: "2026" },
      { kind: "month", key: "2026-11", depth: 1, label: "November" },
      { kind: "month", key: "2026-10", depth: 1, label: "October" },
      { kind: "year", key: "2025", depth: 0, label: "2025" },
    ]);
  });

  it("lists days at depth 2 under an expanded month, newest first", () => {
    expect(sidebarRows(tree, new Set(["2026", "2026-11"]))).toEqual([
      { kind: "year", key: "2026", depth: 0, label: "2026" },
      { kind: "month", key: "2026-11", depth: 1, label: "November" },
      { kind: "day", key: "2026-11-09", depth: 2, label: "Mon 09", ymd: "2026-11-09" },
      { kind: "day", key: "2026-11-08", depth: 2, label: "Sun 08", ymd: "2026-11-08" },
      { kind: "month", key: "2026-10", depth: 1, label: "October" },
      { kind: "year", key: "2025", depth: 0, label: "2025" },
    ]);
  });

  it("hides days of a collapsed month inside an expanded year", () => {
    const rows = sidebarRows(tree, new Set(["2026", "2026-10"]));
    expect(rows.filter((row) => row.kind === "day").map((row) => row.key)).toEqual([
      "2026-10-01",
    ]);
  });

  it("ignores expanded keys with no notes", () => {
    expect(sidebarRows(tree, new Set(["2019", "2019-04"]))).toEqual([
      { kind: "year", key: "2026", depth: 0, label: "2026" },
      { kind: "year", key: "2025", depth: 0, label: "2025" },
    ]);
  });

  it("returns no rows for an empty journal", () => {
    expect(sidebarRows(groupNotes([]), new Set(["2026"]))).toEqual([]);
  });

  it("shows a lone day only after its year and month are expanded", () => {
    const one = groupNotes(["2026-11-09"]);
    expect(sidebarRows(one, new Set())).toEqual([
      { kind: "year", key: "2026", depth: 0, label: "2026" },
    ]);
    expect(sidebarRows(one, new Set(["2026", "2026-11"]))).toHaveLength(3);
  });
});
