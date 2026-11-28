import type { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { ReplaceStep } from "@tiptap/pm/transform";
import type { EditKind } from "../domain/blockTiming";
import {
  createDebounceTimer,
  createIdleTimer,
  shouldOpenBlock,
} from "../domain/blockTiming";
import { formatTimeHm } from "../domain/dateTime";
import type { Journal } from "../services/journal";
import { STAMP_META } from "./stampBlock";

/**
 * Owns the live writing-block state for one day: it opens a block on an
 * insertion after idle, keeps the block open through a burst, saves on a
 * debounce, and closes the block when the idle timer fires.
 */
export function createBlockSession(args: {
  editor: Editor;
  journal: Journal;
  date: string;
  debounceMs: number;
  idleMs: number;
  now?: () => number;
}): {
  dispose(): void;
  setTimings(next: { debounceMs: number; idleMs: number }): void;
  getMarkdown(): string;
} {
  const { editor, journal, date, debounceMs, idleMs } = args;
  const now = args.now ?? Date.now;

  let currentIdleMs = idleMs;
  let lastActivityAt: number | null = null;
  let applying = false;

  const idleTimer = createIdleTimer({
    ms: idleMs,
    onIdle: () => {
      lastActivityAt = null;
    },
  });

  const debounceTimer = createDebounceTimer({
    ms: debounceMs,
    onFlush: () => {
      void journal.writeDay(date, editor.getMarkdown());
    },
  });

  function editKind(transaction: Transaction): EditKind {
    return transaction.doc.content.size > transaction.before.content.size
      ? "insert"
      : "delete";
  }

  function insertionInfo(
    transaction: Transaction,
  ): { pos: number; length: number } | null {
    for (const step of transaction.steps) {
      if (step instanceof ReplaceStep && step.from === step.to) {
        return {
          pos: transaction.mapping.map(step.from, -1),
          length: step.slice.size,
        };
      }
    }
    return null;
  }

  function openBlockAt(pos: number, length: number, time: string) {
    const { state } = editor;
    const $pos = state.doc.resolve(pos);
    const hibikiType = state.schema.nodes.hibikiBlock;

    let hibikiDepth = 0;
    for (let d = $pos.depth; d >= 1; d--) {
      if ($pos.node(d).type === hibikiType) {
        hibikiDepth = d;
        break;
      }
    }

    if (hibikiDepth === 0) {
      editor.chain().focus().wrapIn(hibikiType, { time }).run();
      removeTrailingEmptyParagraph();
    } else {
      const oldTime = ($pos.node(hibikiDepth).attrs.time as string | null) ?? null;
      const tr = state.tr;
      tr.split(pos, $pos.depth, [{ type: hibikiType, attrs: { time } }]);

      // A mid-block insertion splits three ways: the text before and after the
      // inserted text keeps the old time, and the inserted text gets the new
      // time. When the insertion is at the end of the block there is nothing
      // after it, so the second split would only add an empty block.
      const hasContentAfter =
        length > 0 &&
        state.doc.textBetween(pos + length, $pos.end(hibikiDepth)).trim().length > 0;
      if (hasContentAfter) {
        const afterInsert = tr.mapping.map(pos + length, -1);
        const $after = tr.doc.resolve(afterInsert);
        tr.split(afterInsert, $after.depth, [
          { type: hibikiType, attrs: { time: oldTime } },
        ]);
      }
      editor.view.dispatch(tr);
    }
  }

  // `wrapIn` at the end of the document leaves a trailing empty paragraph for
  // the cursor. Drop it so the block is the only top-level node; the cursor
  // already sits inside the block.
  function removeTrailingEmptyParagraph() {
    const doc = editor.state.doc;
    const last = doc.lastChild;
    if (last && last.type.name === "paragraph" && last.childCount === 0) {
      editor.view.dispatch(
        editor.state.tr.delete(doc.content.size - last.nodeSize, doc.content.size),
      );
    }
  }

  const onUpdate = ({ transaction }: { transaction: Transaction }) => {
    if (applying || !transaction.docChanged) {
      return;
    }

    const current = now();
    const kind = editKind(transaction);
    // The manual stamp splits on purpose. A split is a ReplaceStep with
    // `from === to`, so `insertionInfo` reads it as an insertion, and without
    // this guard one press would open a second block at the split.
    const stamped = transaction.getMeta(STAMP_META) === true;

    if (kind === "insert" && !stamped) {
      const info = insertionInfo(transaction);
      if (
        info !== null &&
        shouldOpenBlock({ lastActivityAt, now: current, kind, idleMs: currentIdleMs })
      ) {
        applying = true;
        try {
          openBlockAt(info.pos, info.length, formatTimeHm(new Date(current)));
        } finally {
          applying = false;
        }
      }
    }

    lastActivityAt = current;
    idleTimer.poke();
    debounceTimer.schedule();
  };

  editor.on("update", onUpdate);

  return {
    dispose() {
      editor.off("update", onUpdate);
      idleTimer.dispose();
      debounceTimer.dispose();
    },
    setTimings(next) {
      currentIdleMs = next.idleMs;
      debounceTimer.setMs(next.debounceMs);
      idleTimer.setMs(next.idleMs);
    },
    getMarkdown() {
      return editor.getMarkdown();
    },
  };
}
