import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDebounceTimer, createIdleTimer, shouldOpenBlock } from "./blockTiming";

describe("shouldOpenBlock", () => {
  it("opens on an insert with no prior activity", () => {
    expect(
      shouldOpenBlock({ lastActivityAt: null, now: 1000, kind: "insert", idleMs: 500 }),
    ).toBe(true);
  });

  it("stays closed on an insert within the idle window", () => {
    expect(
      shouldOpenBlock({ lastActivityAt: 1000, now: 1400, kind: "insert", idleMs: 500 }),
    ).toBe(false);
  });

  it("opens on an insert after the idle window", () => {
    expect(
      shouldOpenBlock({ lastActivityAt: 1000, now: 1500, kind: "insert", idleMs: 500 }),
    ).toBe(true);
  });

  it("never opens on a delete", () => {
    expect(
      shouldOpenBlock({ lastActivityAt: null, now: 1000, kind: "delete", idleMs: 500 }),
    ).toBe(false);
    expect(
      shouldOpenBlock({ lastActivityAt: 1000, now: 9999, kind: "delete", idleMs: 500 }),
    ).toBe(false);
  });
});

describe("createDebounceTimer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("fires onFlush once after a burst of schedules", () => {
    const onFlush = vi.fn();
    const timer = createDebounceTimer({ ms: 1000, onFlush });
    timer.schedule();
    timer.schedule();
    timer.schedule();

    vi.advanceTimersByTime(999);
    expect(onFlush).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onFlush).toHaveBeenCalledTimes(1);
    timer.dispose();
  });

  it("cancel suppresses the flush", () => {
    const onFlush = vi.fn();
    const timer = createDebounceTimer({ ms: 1000, onFlush });
    timer.schedule();
    timer.cancel();

    vi.advanceTimersByTime(5000);
    expect(onFlush).not.toHaveBeenCalled();
    timer.dispose();
  });

  it("flush fires immediately and cancels the pending timer", () => {
    const onFlush = vi.fn();
    const timer = createDebounceTimer({ ms: 1000, onFlush });
    timer.schedule();
    timer.flush();
    expect(onFlush).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(5000);
    expect(onFlush).toHaveBeenCalledTimes(1);
    timer.dispose();
  });
});

describe("createIdleTimer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("fires onIdle once after ms with no poke", () => {
    const onIdle = vi.fn();
    const timer = createIdleTimer({ ms: 1000, onIdle });

    vi.advanceTimersByTime(999);
    expect(onIdle).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onIdle).toHaveBeenCalledTimes(1);
    timer.dispose();
  });

  it("poke resets the clock", () => {
    const onIdle = vi.fn();
    const timer = createIdleTimer({ ms: 1000, onIdle });

    vi.advanceTimersByTime(900);
    timer.poke();
    vi.advanceTimersByTime(900);
    expect(onIdle).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    expect(onIdle).toHaveBeenCalledTimes(1);
    timer.dispose();
  });
});
