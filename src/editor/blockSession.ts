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
import { nothingAbove } from "./docText";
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

  function insertionInfo(transaction: Transaction): { from: number; to: number } | null {
    for (const step of transaction.steps) {
      if (step instanceof ReplaceStep && step.from === step.to) {
        return {
          from: transaction.mapping.map(step.from, -1),
          to: transaction.mapping.map(step.from, 1),
        };
      }
    }
    return null;
  }

  function openBlockAt(from: number, to: number, time: string) {
    const { state } = editor;
    const $from = state.doc.resolve(from);
    const hibikiType = state.schema.nodes.hibikiBlock;

    let hibikiDepth = 0;
    for (let d = $from.depth; d >= 1; d--) {
      if ($from.node(d).type === hibikiType) {
        hibikiDepth = d;
        break;
      }
    }

    if (hibikiDepth === 0) {
      editor.chain().focus().wrapIn(hibikiType, { time }).run();
      removeTrailingEmptyParagraph();
      return;
    }

    // A block split, such as Enter, already made a textblock out of the
    // insertion. Splitting the block at the old caret would copy that empty
    // textblock into the block above, so the boundary goes at the start of
    // the textblock that holds the text instead. The same holds for typing
    // into a textblock that is still empty.
    const $to = state.doc.resolve(to);
    const textblockDepth = $to.depth;
    if (
      textblockDepth === hibikiDepth + 1 &&
      $to.node(textblockDepth).isTextblock &&
      nothingAbove(state.doc, $to.start(textblockDepth), from)
    ) {
      const start = $to.before(textblockDepth);
      // Nothing to keep above the textblock: the text already belongs to this
      // block, and an empty block above it would break the schema.
      if (start > $from.start(hibikiDepth)) {
        const tr = state.tr.split(start, hibikiDepth, [
          { type: hibikiType, attrs: { time } },
        ]);
        editor.view.dispatch(tr);
      }
      return;
    }

    const oldTime = ($from.node(hibikiDepth).attrs.time as string | null) ?? null;
    const tr = state.tr;
    tr.split(from, $from.depth, [{ type: hibikiType, attrs: { time } }]);

    // A mid-block insertion splits three ways: the text before and after the
    // inserted text keeps the old time, and the inserted text gets the new
    // time. When the insertion is at the end of the block there is nothing
    // after it, so the second split would only add an empty block.
    const hasContentAfter =
      to > from && state.doc.textBetween(to, $from.end(hibikiDepth)).trim().length > 0;
    if (hasContentAfter) {
      const afterInsert = tr.mapping.map(to, -1);
      const $after = tr.doc.resolve(afterInsert);
      tr.split(afterInsert, $after.depth, [
        { type: hibikiType, attrs: { time: oldTime } },
      ]);
    }
    editor.view.dispatch(tr);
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
          openBlockAt(info.from, info.to, formatTimeHm(new Date(current)));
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
