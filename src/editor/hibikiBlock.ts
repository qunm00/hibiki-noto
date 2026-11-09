import type {
  JSONContent,
  MarkdownLexerConfiguration,
  MarkdownParseHelpers,
  MarkdownRendererHelpers,
  MarkdownToken,
  RenderContext,
} from "@tiptap/core";
import { mergeAttributes, Node } from "@tiptap/core";

/**
 * A timed writing block. In the document it is a `div[data-hibiki-block]` with
 * an optional `data-time`. In Markdown it serializes to a marker comment line
 * (`<!-- hibiki: HH:MM -->`) followed by its block content.
 */
export const HibikiBlock = Node.create({
  name: "hibikiBlock",
  group: "block",
  atom: false,
  defining: true,
  content: "(paragraph | heading | bulletList | orderedList)+",

  addAttributes() {
    return {
      time: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute("data-time"),
        renderHTML: (attributes: { time?: string | null }) => {
          if (!attributes.time) {
            return {};
          }
          return { "data-time": attributes.time };
        },
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-hibiki-block]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-hibiki-block": "" }), 0];
  },

  parseMarkdown(token: MarkdownToken, helpers: MarkdownParseHelpers) {
    const time = (token.attributes?.time as string | undefined) ?? null;
    const content = helpers.parseChildren(token.tokens || []);
    return helpers.createNode("hibikiBlock", time ? { time } : {}, content);
  },

  renderMarkdown(
    node: JSONContent,
    helpers: MarkdownRendererHelpers,
    _ctx: RenderContext,
  ): string {
    const time = node.attrs?.time ?? null;
    const body = helpers.renderChildren(node.content || [], "\n\n");
    if (!time) {
      return body;
    }
    return `<!-- hibiki: ${time} -->\n${body}`;
  },

  markdownTokenizer: {
    name: "hibikiBlock",
    level: "block" as const,
    start(src: string): number {
      const match = /^<!-- hibiki: \d{2}:\d{2} -->/m.exec(src);
      return match ? match.index : -1;
    },
    tokenize(src: string, _tokens: MarkdownToken[], lexer: MarkdownLexerConfiguration) {
      const match = /^<!-- hibiki: (\d{2}:\d{2}) -->[ \t]*\n?/.exec(src);
      if (!match) {
        return undefined;
      }

      const marker = match[0];
      const rest = src.slice(marker.length);
      const nextMarker = /^<!-- hibiki: \d{2}:\d{2} -->/m.exec(rest);
      const body = nextMarker ? rest.slice(0, nextMarker.index) : rest;

      let tokens: MarkdownToken[] = [];
      if (body.trim()) {
        tokens = lexer.blockTokens(body);
        for (const token of tokens) {
          if (token.text && (!token.tokens || token.tokens.length === 0)) {
            token.tokens = lexer.inlineTokens(token.text);
          }
        }
        while (tokens.length > 0) {
          const last = tokens[tokens.length - 1];
          if (last.type === "paragraph" && (!last.text || last.text.trim() === "")) {
            tokens.pop();
          } else {
            break;
          }
        }
      }

      return {
        type: "hibikiBlock",
        raw: marker + body,
        attributes: { time: match[1] },
        tokens,
      };
    },
  },
});
