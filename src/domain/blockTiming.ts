export type EditKind = "insert" | "delete";

/**
 * Decides whether an edit opens a new writing block. Only an insertion opens a
 * block, and only when there is no prior activity or the idle window has
 * elapsed since the last activity.
 */
export function shouldOpenBlock(args: {
  lastActivityAt: number | null;
  now: number;
  kind: EditKind;
  idleMs: number;
}): boolean {
  if (args.kind !== "insert") {
    return false;
  }
  if (args.lastActivityAt === null) {
    return true;
  }
  return args.now - args.lastActivityAt >= args.idleMs;
}

/**
 * A settle-and-save timer. `schedule()` restarts the quiet period; a burst of
 * schedules fires `onFlush` once, after `ms` of quiet.
 */
export function createDebounceTimer(args: {
  ms: number;
  onFlush: () => void;
  now?: () => number;
}): {
  schedule(): void;
  cancel(): void;
  flush(): void;
  setMs(ms: number): void;
  dispose(): void;
} {
  let ms = args.ms;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;

  function cancel(): void {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function schedule(): void {
    if (disposed) {
      return;
    }
    cancel();
    timer = setTimeout(() => {
      timer = null;
      args.onFlush();
    }, ms);
  }

  function flush(): void {
    if (disposed) {
      return;
    }
    cancel();
    args.onFlush();
  }

  function dispose(): void {
    disposed = true;
    cancel();
  }

  // A pending timer keeps its delay; the next schedule uses the new value.
  function setMs(next: number): void {
    ms = next;
  }

  return { schedule, cancel, flush, setMs, dispose };
}

/**
 * A close-the-block timer. `poke()` resets the quiet period; `onIdle` fires
 * once after `ms` with no poke.
 */
export function createIdleTimer(args: {
  ms: number;
  onIdle: () => void;
  now?: () => number;
}): {
  poke(): void;
  setMs(ms: number): void;
  dispose(): void;
} {
  let ms = args.ms;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;

  function schedule(): void {
    if (disposed) {
      return;
    }
    if (timer !== null) {
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      timer = null;
      args.onIdle();
    }, ms);
  }

  function poke(): void {
    schedule();
  }

  // A pending timer keeps its delay; the next poke uses the new value.
  function setMs(next: number): void {
    ms = next;
  }

  function dispose(): void {
    disposed = true;
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  schedule();

  return { poke, setMs, dispose };
}
