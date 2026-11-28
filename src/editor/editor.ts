import { Editor } from "@tiptap/core";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import { Markdown } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";
import { countWords } from "../domain/wordCount";
import { HibikiBlock } from "./hibikiBlock";
import { StampBlock } from "./stampBlock";

/** The copy a blank day shows. It lives beside the extension that renders it. */
export const DAY_PLACEHOLDER = "Write about your day.";

/** Creates the day editor with the block node, the stamp, the placeholder, and Markdown round trip. */
export function createEditor(args: {
  element: HTMLElement;
  content?: string;
  now?: () => number;
}): Editor {
  return new Editor({
    element: args.element,
    extensions: [
      StarterKit.configure({ trailingNode: false }),
      HibikiBlock,
      // The manual stamp reads the clock through `now`, so a test can pin it.
      StampBlock.configure({ now: args.now ?? Date.now }),
      Markdown,
      // Counts the day for the status bar. No limit is set, so the extension's
      // limit plugin stays inert and cannot filter a transaction.
      CharacterCount.configure({ wordCounter: countWords }),
      // A ProseMirror node decoration, so the placeholder sits on the empty
      // paragraph and the caret keeps its first line.
      Placeholder.configure({ placeholder: DAY_PLACEHOLDER }),
    ],
    content: args.content ?? "",
    contentType: "markdown",
  });
}

/**
 * Reports the document's word count now and after every change, and returns a
 * function that stops the reporting.
 */
export function reportWordCount(
  editor: Editor,
  report: (count: number) => void,
): () => void {
  const handler = () => report(editor.storage.characterCount.words());
  editor.on("update", handler);
  handler();
  return () => {
    editor.off("update", handler);
  };
}
