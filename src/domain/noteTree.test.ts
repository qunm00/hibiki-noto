import { describe, expect, it } from "vitest";
import { weekdayShort } from "./dateTime";
import { groupNotes } from "./noteTree";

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
