import type { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";
import { createEditor } from "./editor";

describe("hibikiBlock markdown round trip", () => {
  const editors: Editor[] = [];

  afterEach(() => {
    for (const editor of editors) {
      editor.destroy();
    }
    editors.length = 0;
  });

  function makeEditor(content: string): Editor {
    const element = document.createElement("div");
    const editor = createEditor({ element, content });
    editors.push(editor);
    return editor;
  }

  it("loads one marker into one block and serializes it back", () => {
    const editor = makeEditor("<!-- hibiki: 09:14 -->\n# Day\n\nText");

    const json = editor.getJSON();
    expect(json.content?.length).toBe(1);
    expect(json.content?.[0]?.type).toBe("hibikiBlock");
    expect(json.content?.[0]?.attrs?.time).toBe("09:14");

    const markdown = editor.getMarkdown();
    expect(markdown).toContain("<!-- hibiki: 09:14 -->");
    expect(markdown).toContain("# Day");
    expect(markdown).toContain("Text");
  });

  it("keeps leading untimed text at the top level without a marker", () => {
    const editor = makeEditor("Intro text\n\n<!-- hibiki: 09:14 -->\n# Day");

    const json = editor.getJSON();
    expect(json.content?.length).toBe(2);
    expect(json.content?.[0]?.type).toBe("paragraph");
    expect(json.content?.[1]?.type).toBe("hibikiBlock");

    const markdown = editor.getMarkdown();
    expect(markdown).toContain("Intro text");
    expect(markdown).toContain("<!-- hibiki: 09:14 -->");
  });

  it("keeps two blocks in order with their times", () => {
    const editor = makeEditor(
      "<!-- hibiki: 09:00 -->\nFirst\n\n<!-- hibiki: 10:30 -->\nSecond",
    );

    const json = editor.getJSON();
    const blocks = json.content ?? [];
    expect(blocks.map((node) => node.type)).toEqual(["hibikiBlock", "hibikiBlock"]);
    expect(blocks[0]?.attrs?.time).toBe("09:00");
    expect(blocks[1]?.attrs?.time).toBe("10:30");

    const markdown = editor.getMarkdown();
    expect(markdown.indexOf("09:00")).toBeLessThan(markdown.indexOf("10:30"));
  });

  it("round-trips a markerless file and gains no marker", () => {
    const editor = makeEditor("# Day\n\nText");

    const json = editor.getJSON();
    expect(json.content?.some((node) => node.type === "hibikiBlock")).toBe(false);

    const markdown = editor.getMarkdown();
    expect(markdown).not.toContain("<!-- hibiki:");
  });

  it("treats a malformed marker comment as ordinary text and does not crash", () => {
    const editor = makeEditor("<!-- hibiki: not-a-time -->\nSome text");

    const json = editor.getJSON();
    expect(json.content?.some((node) => node.type === "hibikiBlock")).toBe(false);

    const markdown = editor.getMarkdown();
    expect(markdown.length).toBeGreaterThan(0);
  });
});
