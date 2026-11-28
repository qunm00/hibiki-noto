import type { Editor, JSONContent } from "@tiptap/core";
import { getSchema } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import StarterKit from "@tiptap/starter-kit";
import { afterEach, describe, expect, it } from "vitest";
import { createEditor } from "./editor";
import { HibikiBlock } from "./hibikiBlock";
import { planStamp } from "./stampBlock";

const schema = getSchema([StarterKit, HibikiBlock]);

const p = (...text: string[]) =>
  schema.node("paragraph", null, text.length === 0 ? [] : [schema.text(text.join(""))]);
const block = (time: string | null, ...content: PMNode[]) =>
  schema.node("hibikiBlock", time === null ? {} : { time }, content);
const doc = (...content: PMNode[]) => schema.node("doc", null, content);

describe("planStamp", () => {
  it("splits an untimed paragraph at the caret, with the part above left untimed", () => {
    expect(planStamp(doc(p("abc")), 3, 3)).toEqual([
      { kind: "wrap", from: 0, to: 5, timed: false },
      { kind: "split", pos: 3 },
    ]);
  });

  it("sets the time at the start of a block instead of adding an empty band", () => {
    expect(planStamp(doc(block("09:00", p("abc"))), 2, 2)).toEqual([
      { kind: "setTime", blockPos: 0 },
    ]);
  });

  it("still splits when the caret sits at the end of a block", () => {
    expect(planStamp(doc(block("09:00", p("abc"))), 5, 5)).toEqual([
      { kind: "split", pos: 5 },
    ]);
  });

  it("wraps a highlighted run of untimed paragraphs once", () => {
    expect(planStamp(doc(p("one"), p("two")), 1, 9)).toEqual([
      { kind: "wrap", from: 0, to: 10, timed: true },
    ]);
  });

  it("sets the time on an untimed block that holds the selection", () => {
    expect(planStamp(doc(block(null, p("one"))), 3, 4)).toEqual([
      { kind: "setTime", blockPos: 0 },
    ]);
  });

  it("leaves a highlighted timed block alone", () => {
    expect(planStamp(doc(block("09:00", p("one"))), 3, 4)).toEqual([]);
  });

  it("leaves the timed block alone and wraps the untimed text beside it", () => {
    // The block is 0..7 and the paragraph is 7..12.
    expect(planStamp(doc(block("09:00", p("one")), p("two")), 2, 12)).toEqual([
      { kind: "wrap", from: 7, to: 12, timed: true },
    ]);
  });
});

describe("StampBlock", () => {
  const PINNED = new Date(2026, 10, 9, 9, 12, 0);
  const editors: Array<{ destroy(): void }> = [];

  afterEach(() => {
    for (const editor of editors) {
      editor.destroy();
    }
    editors.length = 0;
  });

  function makeEditor(content: string) {
    const editor = createEditor({
      element: document.createElement("div"),
      content,
      now: () => PINNED.getTime(),
    });
    editors.push(editor);
    return editor;
  }

  // `getJSON()` is declared with a ProseMirror node type in this Tiptap
  // version, but it returns the plain shape that `JSONContent` describes.
  function dayBlocks(editor: Editor): JSONContent[] {
    return (editor.getJSON() as unknown as JSONContent).content ?? [];
  }

  function blockTimes(editor: Editor) {
    return dayBlocks(editor).map((node) => node.attrs?.time ?? null);
  }

  /** Each top-level block's own text, with one newline between its children. */
  function blockTexts(editor: Editor) {
    return dayBlocks(editor).map((block) =>
      (block.content ?? [])
        .map((child) => (child.content ?? []).map((text) => text.text ?? "").join(""))
        .join("\n"),
    );
  }

  function markers(markdown: string) {
    return markdown.match(/<!-- hibiki: \d{2}:\d{2} -->/g) ?? [];
  }

  it("splits an untimed paragraph at the caret and stamps the part below", () => {
    const editor = makeEditor("abc");
    editor.commands.setTextSelection(3);

    editor.commands.stampBlockTime();

    expect(blockTimes(editor)).toEqual([null, "09:12"]);
    expect(blockTexts(editor)).toEqual(["ab", "c"]);
    expect(markers(editor.getMarkdown())).toEqual(["<!-- hibiki: 09:12 -->"]);
  });

  it("sets the time at the start of a block instead of adding an empty band", () => {
    const editor = makeEditor("<!-- hibiki: 09:00 -->\nabc");
    editor.commands.setTextSelection(1);

    editor.commands.stampBlockTime();

    expect(blockTimes(editor)).toEqual(["09:12"]);
    expect(markers(editor.getMarkdown())).toEqual(["<!-- hibiki: 09:12 -->"]);
  });

  it("leaves a highlighted timed block alone and reports it did nothing", () => {
    const editor = makeEditor("<!-- hibiki: 09:00 -->\none");
    editor.commands.setTextSelection({ from: 2, to: 4 });

    expect(editor.commands.stampBlockTime()).toBe(false);
    expect(editor.getMarkdown()).toContain("09:00");
  });

  it("gives one time to a highlighted run of untimed paragraphs", () => {
    const editor = makeEditor("one\n\ntwo");
    editor.commands.setTextSelection({ from: 1, to: 9 });

    editor.commands.stampBlockTime();

    expect(blockTimes(editor)).toEqual(["09:12"]);
    expect(blockTexts(editor)).toEqual(["one\ntwo"]);
  });

  it("splits a heading in two", () => {
    const editor = makeEditor("# One");
    // After "On", so the split leaves text on both sides.
    editor.commands.setTextSelection(3);

    editor.commands.stampBlockTime();

    const blocks = dayBlocks(editor);
    expect(blockTimes(editor)).toEqual([null, "09:12"]);
    expect(blocks.map((node) => node.content?.[0]?.type)).toEqual(["heading", "heading"]);
    expect(blocks.map((node) => node.content?.[0]?.attrs?.level)).toEqual([1, 1]);
    expect(blockTexts(editor)).toEqual(["On", "e"]);
  });

  it("does not split again on a second press in the fresh band", () => {
    const editor = makeEditor("abc");
    editor.commands.setTextSelection(3);

    editor.commands.stampBlockTime();
    editor.commands.stampBlockTime();

    expect(blockTimes(editor)).toEqual([null, "09:12"]);
  });

  // The split may cut the list in two or fall back to stamping the block,
  // depending on what ProseMirror does at that depth. Either way no word may
  // be lost and the day gets one marker.
  it("keeps every word when the caret is inside a list item", () => {
    const editor = makeEditor("- one\n- two");
    editor.commands.setTextSelection(10);

    editor.commands.stampBlockTime();

    expect(editor.getText().replace(/\s+/g, " ").trim()).toBe("one two");
    expect(dayBlocks(editor).every((n) => n.type === "hibikiBlock")).toBe(true);
    expect(markers(editor.getMarkdown())).toHaveLength(1);
  });

  it("stamps on Mod-Shift-t", () => {
    const editor = makeEditor("abc");
    editor.commands.setTextSelection(3);

    editor.view.dom.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "t",
        shiftKey: true,
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );

    expect(blockTimes(editor)).toEqual([null, "09:12"]);
  });
});
