import { describe, expect, it } from "vitest";
import type { AppSettings } from "../services/settings";
import {
  DEFAULT_DEBOUNCE_MS,
  DEFAULT_IDLE_MS,
  MAX_DEBOUNCE_SECONDS,
  MAX_IDLE_MINUTES,
  MIN_DEBOUNCE_SECONDS,
  MIN_IDLE_MINUTES,
  minutesToMs,
  msToMinutes,
  msToSeconds,
  normalizeSettings,
  secondsToMs,
} from "./settingsValues";

const settings = (overrides: Partial<AppSettings> = {}): AppSettings => ({
  journalDir: "/tmp/j",
  debounceMs: DEFAULT_DEBOUNCE_MS,
  idleMs: DEFAULT_IDLE_MS,
  ...overrides,
});

describe("settingsValues", () => {
  it("keeps the defaults from the settings file", () => {
    expect(DEFAULT_DEBOUNCE_MS).toBe(1000);
    expect(DEFAULT_IDLE_MS).toBe(300_000);
    expect(MIN_DEBOUNCE_SECONDS).toBe(1);
    expect(MAX_DEBOUNCE_SECONDS).toBe(60);
    expect(MIN_IDLE_MINUTES).toBe(1);
    expect(MAX_IDLE_MINUTES).toBe(1440);
  });

  it("converts milliseconds to seconds and back", () => {
    expect(msToSeconds(1000)).toBe(1);
    expect(msToSeconds(500)).toBe(0.5);
    expect(secondsToMs(1)).toBe(1000);
    expect(secondsToMs(1.5)).toBe(1500);
  });

  it("converts milliseconds to minutes and back", () => {
    expect(msToMinutes(300_000)).toBe(5);
    expect(minutesToMs(5)).toBe(300_000);
    expect(minutesToMs(0.5)).toBe(30_000);
  });

  it("round trips a value through both units", () => {
    expect(secondsToMs(msToSeconds(2500))).toBe(2500);
    expect(minutesToMs(msToMinutes(90_000))).toBe(90_000);
  });

  it("leaves a value already in range alone", () => {
    expect(normalizeSettings(settings())).toEqual(settings());
  });

  it("rounds a value that is not a whole unit", () => {
    // 1.499 s rounds to 1 s, and 2.5 min rounds to 3 min.
    expect(normalizeSettings(settings({ debounceMs: 1499 })).debounceMs).toBe(1000);
    expect(normalizeSettings(settings({ idleMs: 150_000 })).idleMs).toBe(180_000);
  });

  it("clamps the debounce to the lowest and highest seconds", () => {
    expect(normalizeSettings(settings({ debounceMs: 0 })).debounceMs).toBe(1000);
    expect(normalizeSettings(settings({ debounceMs: -5000 })).debounceMs).toBe(1000);
    expect(normalizeSettings(settings({ debounceMs: 120_000 })).debounceMs).toBe(60_000);
  });

  it("clamps the idle time to the lowest and highest minutes", () => {
    expect(normalizeSettings(settings({ idleMs: 0 })).idleMs).toBe(60_000);
    expect(normalizeSettings(settings({ idleMs: -1 })).idleMs).toBe(60_000);
    expect(normalizeSettings(settings({ idleMs: 2000 * 60_000 })).idleMs).toBe(
      1440 * 60_000,
    );
  });

  it("raises the idle time above the debounce when it is not larger", () => {
    const equal = normalizeSettings({
      journalDir: null,
      debounceMs: 60_000,
      idleMs: 60_000,
    });
    expect(equal.idleMs).toBe(120_000);

    const smaller = normalizeSettings({
      journalDir: null,
      debounceMs: 30_000,
      idleMs: 10_000,
    });
    expect(smaller.idleMs).toBe(60_000);
  });

  it("falls back to the defaults for a value that is not a number", () => {
    const broken = { journalDir: "/tmp/j", debounceMs: Number.NaN, idleMs: Number.NaN };
    expect(normalizeSettings(broken)).toEqual({
      journalDir: "/tmp/j",
      debounceMs: DEFAULT_DEBOUNCE_MS,
      idleMs: DEFAULT_IDLE_MS,
    });
  });

  it("never changes the journal folder", () => {
    expect(
      normalizeSettings({ journalDir: null, debounceMs: 5000, idleMs: 60_000 })
        .journalDir,
    ).toBe(null);
    expect(
      normalizeSettings({ journalDir: "/a", debounceMs: 0, idleMs: 0 }).journalDir,
    ).toBe("/a");
  });
});
