import { Extension } from "@tiptap/core";
import type { NodeType, Node as PMNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { formatTimeHm } from "../domain/dateTime";

/** The node name that `HibikiBlock` registers. The planner works on the schema by name. */
const BLOCK_TYPE = "hibikiBlock";

/**
 * Marks the transaction a stamp dispatches. `blockSession` reads it to keep the
 * automatic block open off that transaction: a stamp splits on purpose, and the
 * split would otherwise read as an insertion after a pause and open a second
 * block.
 */
export const STAMP_META = "hibikiStamp";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    stampBlock: {
      stampBlockTime: () => ReturnType;
    };
  }
}

/**
 * One step of a stamp, in the coordinates of the document the plan was made
 * against. `blockPos` is the position before the block node, which is what
 * `tr.setNodeMarkup` takes. `timed` says whether the wrapped block carries the
 * new time or stays untimed.
 */
export type StampAction =
  | { kind: "setTime"; blockPos: number }
  | { kind: "split"; pos: number }
  | { kind: "wrap"; from: number; to: number; timed: boolean };

/** True when the text between a container's content start and the position is empty. */
function nothingAbove(doc: PMNode, contentStart: number, pos: number): boolean {
  if (pos <= contentStart) {
    return true;
  }
  return doc.textBetween(contentStart, pos, "") === "";
}

/** The top-level node that strictly contains the position, with its offset. */
function topLevelAt(doc: PMNode, pos: number): { node: PMNode; offset: number } | null {
  let found: { node: PMNode; offset: number } | null = null;
  doc.forEach((node, offset) => {
    if (found === null && pos > offset && pos < offset + node.nodeSize) {
      found = { node, offset };
    }
  });
  return found;
}

/** The depth of the enclosing `hibikiBlock`, or 0 when the position is outside every block. */
function blockDepth(doc: PMNode, pos: number): number {
  const $pos = doc.resolve(pos);
  for (let depth = $pos.depth; depth >= 1; depth--) {
    if ($pos.node(depth).type.name === BLOCK_TYPE) {
      return depth;
    }
  }
  return 0;
}

/**
 * Decides what one stamp does, without touching an editor.
 *
 * A caret splits at itself, so the text above keeps its time and the text from
 * the caret down takes the new one. When there is no text above the caret in
 * its container, the container takes the time instead, because a split there
 * would leave an empty band. A selection never splits: every block it touches
 * that has no time gets one, and adjacent untimed text is wrapped once.
 */
export function planStamp(doc: PMNode, from: number, to: number): StampAction[] {
  if (from !== to) {
    return planSelection(doc, from, to);
  }

  const depth = blockDepth(doc, from);
  if (depth > 0) {
    const $pos = doc.resolve(from);
    if (nothingAbove(doc, $pos.start(depth), from)) {
      return [{ kind: "setTime", blockPos: $pos.before(depth) }];
    }
    return [{ kind: "split", pos: from }];
  }

  const top = topLevelAt(doc, from);
  if (top === null) {
    return [];
  }
  const range = { from: top.offset, to: top.offset + top.node.nodeSize };
  if (nothingAbove(doc, top.offset + 1, from)) {
    return [{ kind: "wrap", ...range, timed: true }];
  }
  return [
    { kind: "wrap", ...range, timed: false },
    { kind: "split", pos: from },
  ];
}

/** The selection plan: stamp the blocks it touches, and wrap the untimed text once. */
function planSelection(doc: PMNode, from: number, to: number): StampAction[] {
  const actions: StampAction[] = [];
  let run: { from: number; to: number } | null = null;

  const flush = () => {
    if (run !== null) {
      actions.push({ kind: "wrap", ...run, timed: true });
      run = null;
    }
  };

  doc.forEach((node, offset) => {
    const start = offset;
    const end = offset + node.nodeSize;
    if (!(start < to && end > from)) {
      return;
    }
    if (node.type.name === BLOCK_TYPE) {
      flush();
      if (node.attrs.time == null) {
        actions.push({ kind: "setTime", blockPos: offset });
      }
      return;
    }
    run = run === null ? { from: start, to: end } : { from: run.from, to: end };
  });
  flush();

  return actions;
}

/**
 * Drops the empty paragraph a wrap leaves at the end of the document. The caret
 * already sits inside the block, so the paragraph is only there for the cursor.
 */
function dropTrailingEmptyParagraph(tr: Transaction): void {
  const last = tr.doc.lastChild;
  if (last !== null && last.type.name === "paragraph" && last.childCount === 0) {
    tr.delete(tr.doc.content.size - last.nodeSize, tr.doc.content.size);
  }
}

/**
 * Applies a plan to one transaction. Every position goes through the mapping
 * first, because a wrap earlier in the plan shifts the positions after it.
 */
function applyStamp(
  tr: Transaction,
  actions: StampAction[],
  time: string,
  hibikiType: NodeType,
): void {
  for (const action of actions) {
    if (action.kind === "wrap") {
      const from = tr.mapping.map(action.from);
      const to = tr.mapping.map(action.to);
      const range = tr.doc.resolve(from).blockRange(tr.doc.resolve(to));
      if (range !== null) {
        tr.wrap(range, [{ type: hibikiType, attrs: action.timed ? { time } : {} }]);
      }
    } else if (action.kind === "setTime") {
      const pos = tr.mapping.map(action.blockPos);
      const node = tr.doc.nodeAt(pos);
      if (node !== null) {
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, time });
      }
    } else {
      const pos = tr.mapping.map(action.pos, -1);
      const $pos = tr.doc.resolve(pos);
      tr.split(pos, $pos.depth, [{ type: hibikiType, attrs: { time } }]);
    }
  }
  dropTrailingEmptyParagraph(tr);
}

/**
 * One press places a time on purpose. With a caret it splits the block there,
 * so the text above keeps its time and the text below takes the new one. With a
 * selection it never splits: the blocks it touches take the time if they have
 * none, and untimed text is wrapped once. A block that already has a time keeps
 * it, so an existing time is never rewritten.
 */
export const StampBlock = Extension.create<{ now: () => number }>({
  name: "stampBlock",

  addOptions() {
    return { now: Date.now };
  },

  addCommands() {
    return {
      stampBlockTime:
        () =>
        ({ editor, tr, dispatch }) => {
          const actions = planStamp(tr.doc, tr.selection.from, tr.selection.to);
          if (actions.length === 0) {
            return false;
          }
          const hibikiType = editor.schema.nodes[BLOCK_TYPE];
          if (hibikiType === undefined) {
            return false;
          }
          tr.setMeta(STAMP_META, true);
          if (dispatch) {
            applyStamp(
              tr,
              actions,
              formatTimeHm(new Date(this.options.now())),
              hibikiType,
            );
          }
          return true;
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      "Mod-Shift-t": () => this.editor.commands.stampBlockTime(),
    };
  },
});
