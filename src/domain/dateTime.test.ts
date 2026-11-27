import { describe, expect, it } from "vitest";
import {
  dayNumber,
  formatDateLong,
  formatDateYmd,
  formatTimeHm,
  latestDay,
  monthNameEn,
  monthOf,
  todayYmd,
  weekdayShort,
  yearOf,
} from "./dateTime";

describe("formatTimeHm", () => {
  it("formats 24-hour local time zero-padded", () => {
    expect(formatTimeHm(new Date(2026, 10, 9, 9, 5))).toBe("09:05");
    expect(formatTimeHm(new Date(2026, 10, 9, 23, 59))).toBe("23:59");
    expect(formatTimeHm(new Date(2026, 10, 9, 0, 0))).toBe("00:00");
  });
});

describe("formatDateYmd", () => {
  it("formats a local date zero-padded", () => {
    expect(formatDateYmd(new Date(2026, 10, 9))).toBe("2026-11-09");
    expect(formatDateYmd(new Date(2026, 0, 1))).toBe("2026-01-01");
  });
});

describe("todayYmd", () => {
  it("returns today's local date", () => {
    expect(todayYmd()).toBe(formatDateYmd(new Date()));
  });
});

describe("formatDateLong", () => {
  it("writes the day out in words", () => {
    expect(formatDateLong("2026-11-09", "en-GB")).toBe("Monday, 9 November 2026");
    expect(formatDateLong("2026-01-01", "en-GB")).toBe("Thursday, 1 January 2026");
  });

  // `new Date("2026-11-09")` parses as UTC midnight, so on a machine west of
  // UTC it is still 8 November locally. The formatter must not read the string
  // that way.
  it("reads the day as local time on a machine west of UTC", () => {
    const previous = process.env.TZ;
    process.env.TZ = "Pacific/Honolulu";
    try {
      expect(new Date("2026-11-09").getDate()).toBe(8);
      expect(formatDateLong("2026-11-09", "en-GB")).toBe("Monday, 9 November 2026");
    } finally {
      process.env.TZ = previous;
    }
  });
});

describe("day-part helpers", () => {
  it("splits a YYYY-MM-DD into year, month, day", () => {
    expect(yearOf("2026-11-09")).toBe(2026);
    expect(monthOf("2026-11-09")).toBe(11);
    expect(dayNumber("2026-11-09")).toBe(9);
  });

  it("names months in English", () => {
    expect(monthNameEn(1)).toBe("January");
    expect(monthNameEn(11)).toBe("November");
    expect(monthNameEn(12)).toBe("December");
  });

  it("returns the short weekday in the locale", () => {
    expect(weekdayShort("2026-11-09", "en-US")).toBe("Mon");
    expect(weekdayShort("2026-11-08", "en-US")).toBe("Sun");
  });
});

describe("latestDay", () => {
  it("takes the last of a sorted list", () => {
    expect(latestDay(["2026-09-01", "2026-11-09", "2026-11-10"])).toBe("2026-11-10");
  });

  // The Rust side sorts, but the rule must not depend on that: a newer day in
  // an unsorted list still wins, and a year rollover is not a string accident.
  it("takes the newest of an unsorted list", () => {
    expect(latestDay(["2026-11-09", "2025-12-31", "2026-01-02"])).toBe("2026-11-09");
  });

  it("returns null for a folder with no day", () => {
    expect(latestDay([])).toBeNull();
  });
});
