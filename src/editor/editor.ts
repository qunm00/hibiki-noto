import { Editor } from "@tiptap/core";
import { Placeholder } from "@tiptap/extensions";
import { Markdown } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";
import { HibikiBlock } from "./hibikiBlock";

/** The copy a blank day shows. It lives beside the extension that renders it. */
export const DAY_PLACEHOLDER = "Write about your day.";

/** Creates the day editor with the block node, the placeholder, and Markdown round trip. */
export function createEditor(args: { element: HTMLElement; content?: string }): Editor {
  return new Editor({
    element: args.element,
    extensions: [
      StarterKit.configure({ trailingNode: false }),
      HibikiBlock,
      Markdown,
      // A ProseMirror node decoration, so the placeholder sits on the empty
      // paragraph and the caret keeps its first line.
      Placeholder.configure({ placeholder: DAY_PLACEHOLDER }),
    ],
    content: args.content ?? "",
    contentType: "markdown",
  });
}
