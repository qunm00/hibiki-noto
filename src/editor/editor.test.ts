import { afterEach, describe, expect, it, vi } from "vitest";
import { createEditor, reportWordCount } from "./editor";

describe("reportWordCount", () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    for (const fn of cleanups) {
      fn();
    }
    cleanups.length = 0;
  });

  function makeEditor() {
    const editor = createEditor({ element: document.createElement("div"), content: "" });
    const report = vi.fn();
    const stop = reportWordCount(editor, report);
    // Stop the reporting before the editor goes away, in that order.
    cleanups.push(() => {
      stop();
      editor.destroy();
    });
    return { editor, report };
  }

  it("counts with the segmenter rule, not a space split", () => {
    const { editor, report } = makeEditor();

    expect(report).toHaveBeenLastCalledWith(0);

    editor.commands.insertContent("hello there");
    expect(report).toHaveBeenLastCalledWith(2);

    // A space split returns one word for the sentence, so this pins the rule.
    editor.commands.insertContent(" 日本語の文章です。");
    expect(report).toHaveBeenLastCalledWith(6);
  });

  it("stops reporting once the returned function runs", () => {
    // The stop function is the thing under test, so this test builds its own
    // editor instead of using `makeEditor`.
    const editor = createEditor({ element: document.createElement("div"), content: "" });
    const report = vi.fn();
    const stop = reportWordCount(editor, report);
    cleanups.push(() => {
      stop();
      editor.destroy();
    });

    editor.commands.insertContent("hello there");
    expect(report).toHaveBeenCalledTimes(2);

    stop();
    editor.commands.insertContent(" more words");

    expect(report).toHaveBeenCalledTimes(2);
  });
});
