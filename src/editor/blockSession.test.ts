import type { Editor, JSONContent } from "@tiptap/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Journal } from "../services/journal";
import { createBlockSession } from "./blockSession";
import { createEditor } from "./editor";

describe("createBlockSession", () => {
  const cleanups: Array<() => void> = [];

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    for (const fn of cleanups) {
      fn();
    }
    cleanups.length = 0;
    vi.useRealTimers();
  });

  function setup(opts?: { debounceMs?: number; idleMs?: number; content?: string }) {
    const editor: Editor = createEditor({
      element: document.createElement("div"),
      content: opts?.content,
    });
    const writeDay = vi.fn().mockResolvedValue(undefined);
    const journal: Journal = {
      pickFolder: vi.fn().mockResolvedValue(null),
      readDay: vi.fn().mockResolvedValue(""),
      writeDay,
      ensureDay: vi.fn().mockResolvedValue(false),
      listDays: vi.fn().mockResolvedValue([]),
      normalizeLayout: vi.fn().mockResolvedValue(undefined),
    };
    const session = createBlockSession({
      editor,
      journal,
      date: "2026-11-09",
      debounceMs: opts?.debounceMs ?? 1000,
      idleMs: opts?.idleMs ?? 1000,
    });
    cleanups.push(() => {
      session.dispose();
      editor.destroy();
    });
    return { editor, writeDay, session };
  }

  it("opens one block on the first insertion with the current time", () => {
    vi.setSystemTime(new Date(2026, 10, 9, 9, 14, 0));
    const { editor } = setup();

    editor.chain().focus().insertContent("x").run();

    const blocks = editor.getJSON().content ?? [];
    expect(blocks.length).toBe(1);
    expect(blocks[0]?.type).toBe("hibikiBlock");
    expect(blocks[0]?.attrs?.time).toBe("09:14");
  });

  it("keeps one block when inserting again within the idle window", () => {
    vi.setSystemTime(new Date(2026, 10, 9, 9, 14, 0));
    const { editor } = setup();

    editor.chain().focus().insertContent("x").run();
    vi.advanceTimersByTime(500);
    editor.chain().focus().insertContent("y").run();

    const blocks = editor.getJSON().content ?? [];
    expect(blocks.length).toBe(1);
    expect(blocks[0]?.attrs?.time).toBe("09:14");
  });

  it("opens a second block after the idle window", () => {
    vi.setSystemTime(new Date(2026, 10, 9, 9, 14, 0));
    const { editor } = setup();

    editor.chain().focus().insertContent("x").run();
    vi.advanceTimersByTime(1500);
    editor.chain().focus().insertContent("y").run();

    const blocks = editor.getJSON().content ?? [];
    expect(blocks.length).toBe(2);
    expect(blocks[0]?.type).toBe("hibikiBlock");
    expect(blocks[1]?.type).toBe("hibikiBlock");
    expect(blocks[1]?.attrs?.time).toBe("09:14");
  });

  it("a deletion does not open a block", () => {
    vi.setSystemTime(new Date(2026, 10, 9, 9, 14, 0));
    const { editor } = setup();

    editor.chain().focus().insertContent("x").run();
    editor.chain().focus().insertContent("y").run();
    const before = (editor.getJSON().content ?? []).length;

    const { from } = editor.state.selection;
    editor
      .chain()
      .focus()
      .setTextSelection({ from: from - 1, to: from })
      .deleteSelection()
      .run();

    const after = (editor.getJSON().content ?? []).length;
    expect(after).toBe(before);
  });

  function textOf(node: JSONContent): string {
    if (node.type === "text") {
      return node.text ?? "";
    }
    return (node.content ?? []).map(textOf).join("");
  }

  function blocksOf(editor: Editor): JSONContent[] {
    return (editor.getJSON().content ?? []).filter((node) => node.type === "hibikiBlock");
  }

  it("opens the new block at Enter without a blank paragraph above", () => {
    vi.setSystemTime(new Date(2026, 10, 9, 9, 5, 0));
    const { editor } = setup({
      idleMs: 1000,
      content: "<!-- hibiki: 09:00 -->\nFirst paragraph",
    });

    editor
      .chain()
      .focus()
      .setTextSelection(editor.state.doc.content.size - 1)
      .run();
    vi.advanceTimersByTime(1500);
    editor.chain().focus().splitBlock().run();
    editor.chain().focus().insertContent("x").run();

    const blocks = blocksOf(editor);
    expect(blocks.length).toBe(2);
    expect(blocks[0]?.attrs?.time).toBe("09:00");
    expect(textOf(blocks[0])).toBe("First paragraph");
    expect(blocks[1]?.attrs?.time).toBe("09:05");
    expect(textOf(blocks[1])).toBe("x");
    expect(blocks[1]?.content?.length).toBe(1);
  });

  it("opens the new block at a mid-paragraph Enter after idle", () => {
    vi.setSystemTime(new Date(2026, 10, 9, 9, 5, 0));
    const { editor } = setup({
      idleMs: 1000,
      content: "<!-- hibiki: 09:00 -->\nHelloworld",
    });

    editor.chain().focus().setTextSelection(7).run();
    vi.advanceTimersByTime(1500);
    editor.chain().focus().splitBlock().run();

    const blocks = blocksOf(editor);
    expect(blocks.length).toBe(2);
    expect(textOf(blocks[0])).toBe("Hello");
    expect(textOf(blocks[1])).toBe("world");
    expect(blocks[1]?.attrs?.time).toBe("09:05");
  });

  it("takes an empty paragraph made before the pause into the new block", () => {
    vi.setSystemTime(new Date(2026, 10, 9, 9, 5, 0));
    const { editor } = setup({ idleMs: 1000 });

    editor.chain().focus().insertContent("a").run();
    editor.chain().focus().splitBlock().run();
    vi.advanceTimersByTime(1500);
    editor.chain().focus().insertContent("x").run();

    const blocks = blocksOf(editor);
    expect(blocks.length).toBe(2);
    expect(textOf(blocks[0])).toBe("a");
    expect(blocks[0]?.content?.length).toBe(1);
    expect(textOf(blocks[1])).toBe("x");
    expect(blocks[1]?.content?.length).toBe(1);
  });

  it("keeps the text in the block when nothing is above the caret", () => {
    vi.setSystemTime(new Date(2026, 10, 9, 9, 5, 0));
    const { editor } = setup({
      idleMs: 1000,
      content: "<!-- hibiki: 09:00 -->\nbc",
    });

    // The block is all there is, so a split would only copy an empty band
    // into it. The text stays where the caret is.
    editor.chain().focus().setTextSelection(2).run();
    vi.advanceTimersByTime(1500);
    editor.chain().focus().insertContent("x").run();

    const blocks = blocksOf(editor);
    expect(blocks.length).toBe(1);
    expect(blocks[0]?.attrs?.time).toBe("09:00");
    expect(textOf(blocks[0])).toBe("xbc");
  });

  it("splits a block on a mid-block insertion after idle", () => {
    vi.setSystemTime(new Date(2026, 10, 9, 9, 5, 0));
    const { editor } = setup({
      idleMs: 1000,
      content: "<!-- hibiki: 09:00 -->\nFirst paragraph\n\nSecond paragraph",
    });

    editor.chain().focus().setTextSelection(7).run();
    editor.chain().focus().insertContent("X").run();

    const blocks = blocksOf(editor);
    expect(blocks.length).toBe(3);
    expect(blocks[0]?.attrs?.time).toBe("09:00");
    expect(blocks[1]?.attrs?.time).toBe("09:05");
    expect(blocks[2]?.attrs?.time).toBe("09:00");
    expect(textOf(blocks[0])).toBe("First");
    expect(textOf(blocks[1])).toBe("X");
    expect(textOf(blocks[2])).toContain(" paragraph");
    expect(textOf(blocks[2])).toContain("Second paragraph");
  });

  it("saves once per burst and serializes exactly one marker", () => {
    vi.setSystemTime(new Date(2026, 10, 9, 9, 14, 0));
    const { editor, writeDay, session } = setup({ debounceMs: 1000, idleMs: 5000 });

    editor.chain().focus().insertContent("a").run();
    editor.chain().focus().insertContent("b").run();
    editor.chain().focus().insertContent("c").run();

    expect(writeDay).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1000);
    expect(writeDay).toHaveBeenCalledTimes(1);

    const markers = session.getMarkdown().match(/<!-- hibiki:/g) ?? [];
    expect(markers.length).toBe(1);
  });

  it("applies a new idle time to the next insertion", () => {
    vi.setSystemTime(new Date(2026, 10, 9, 9, 14, 0));
    const { editor, session } = setup({ debounceMs: 1000, idleMs: 1000 });

    editor.chain().focus().insertContent("x").run();
    vi.advanceTimersByTime(500);
    session.setTimings({ debounceMs: 1000, idleMs: 100 });
    editor.chain().focus().insertContent("y").run();

    const blocks = editor.getJSON().content ?? [];
    expect(blocks.length).toBe(2);
  });

  it("applies a new debounce to the next save", () => {
    const { editor, writeDay, session } = setup({ debounceMs: 1000, idleMs: 5000 });

    editor.chain().focus().insertContent("a").run();
    session.setTimings({ debounceMs: 300, idleMs: 5000 });
    editor.chain().focus().insertContent("b").run();

    vi.advanceTimersByTime(300);
    expect(writeDay).toHaveBeenCalledTimes(1);
  });

  it("keeps a pending save when the timings change", () => {
    const { editor, writeDay, session } = setup({ debounceMs: 1000, idleMs: 5000 });

    editor.chain().focus().insertContent("a").run();
    vi.advanceTimersByTime(500);
    session.setTimings({ debounceMs: 5000, idleMs: 2000 });

    vi.advanceTimersByTime(500);
    expect(writeDay).toHaveBeenCalledTimes(1);
  });

  it("opens no extra block on the stamp's own split", () => {
    vi.setSystemTime(new Date(2026, 10, 9, 9, 14, 0));
    const { editor } = setup();

    editor.chain().focus().insertContent("one").run();
    // Past the idle window, so the old behaviour would treat the split as an
    // insertion after a pause and open a third block at it.
    vi.setSystemTime(new Date(2026, 10, 9, 9, 20, 0));
    editor.commands.stampBlockTime();

    const blocks = editor.getJSON().content ?? [];
    expect(blocks.length).toBe(2);
    expect(blocks.map((block) => block.attrs?.time)).toEqual(["09:14", "09:20"]);
  });
});
