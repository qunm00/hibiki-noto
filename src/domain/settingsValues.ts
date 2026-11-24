import type { AppSettings } from "../services/settings";

/** The debounce default, mirroring `Settings::default()` in the Rust settings. */
export const DEFAULT_DEBOUNCE_MS = 1000;

/** The idle default, mirroring `Settings::default()` in the Rust settings. */
export const DEFAULT_IDLE_MS = 300_000;

export const MIN_DEBOUNCE_SECONDS = 1;
export const MAX_DEBOUNCE_SECONDS = 60;
export const MIN_IDLE_MINUTES = 1;
export const MAX_IDLE_MINUTES = 1440;

const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60_000;

/** Milliseconds as seconds, for the debounce field. */
export function msToSeconds(ms: number): number {
  return ms / MS_PER_SECOND;
}

/** Seconds as milliseconds, for storage. */
export function secondsToMs(seconds: number): number {
  return seconds * MS_PER_SECOND;
}

/** Milliseconds as minutes, for the idle field. */
export function msToMinutes(ms: number): number {
  return ms / MS_PER_MINUTE;
}

/** Minutes as milliseconds, for storage. */
export function minutesToMs(minutes: number): number {
  return minutes * MS_PER_MINUTE;
}

/** Rounds a value to whole units and holds it inside the given range. */
function clampUnits(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  const units = Math.round(value);
  return Math.min(max, Math.max(min, units));
}

/**
 * Makes stored timings safe for the block timers: whole seconds for the
 * debounce, whole minutes for the idle time, both in range, and the idle time
 * always larger than the debounce. The journal folder is never touched.
 */
export function normalizeSettings(settings: AppSettings): AppSettings {
  const debounceSeconds = clampUnits(
    msToSeconds(settings.debounceMs),
    MIN_DEBOUNCE_SECONDS,
    MAX_DEBOUNCE_SECONDS,
    msToSeconds(DEFAULT_DEBOUNCE_MS),
  );
  const idleMinutes = clampUnits(
    msToMinutes(settings.idleMs),
    MIN_IDLE_MINUTES,
    MAX_IDLE_MINUTES,
    msToMinutes(DEFAULT_IDLE_MS),
  );

  const debounceMs = secondsToMs(debounceSeconds);
  let idleMs = minutesToMs(idleMinutes);
  if (idleMs <= debounceMs) {
    idleMs = debounceMs + MS_PER_MINUTE;
  }

  return { journalDir: settings.journalDir, debounceMs, idleMs };
}
