import type { Node as PMNode } from "@tiptap/pm/model";

/** True when the text between a container's content start and the position is empty. */
export function nothingAbove(doc: PMNode, contentStart: number, pos: number): boolean {
  if (pos <= contentStart) {
    return true;
  }
  return doc.textBetween(contentStart, pos, "") === "";
}
