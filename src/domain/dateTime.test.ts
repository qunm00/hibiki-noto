import { describe, expect, it } from "vitest";
import { formatDateYmd, formatTimeHm, todayYmd } from "./dateTime";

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
