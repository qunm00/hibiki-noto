import { Editor } from "@tiptap/core";
import { Markdown } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";
import { HibikiBlock } from "./hibikiBlock";

/** Creates the day editor with the block node and Markdown round trip. */
export function createEditor(args: { element: HTMLElement; content?: string }): Editor {
  return new Editor({
    element: args.element,
    extensions: [StarterKit.configure({ trailingNode: false }), HibikiBlock, Markdown],
    content: args.content ?? "",
    contentType: "markdown",
  });
}
