import { render, waitFor } from "@testing-library/svelte/svelte5";
import { describe, expect, it, vi } from "vitest";
import type { Journal } from "../services/journal";
import EditorHost from "./EditorHost.svelte";

function makeJournal(): Journal {
  return {
    pickFolder: vi.fn().mockResolvedValue(null),
    readDay: vi.fn().mockResolvedValue(""),
    writeDay: vi.fn().mockResolvedValue(undefined),
    ensureDay: vi.fn().mockResolvedValue(false),
    listDays: vi.fn().mockResolvedValue([]),
    normalizeLayout: vi.fn().mockResolvedValue(undefined),
  };
}

describe("EditorHost", () => {
  function renderDay(content: string, onWordCount = vi.fn()) {
    return {
      onWordCount,
      ...render(EditorHost, {
        props: {
          content,
          journal: makeJournal(),
          date: "2026-11-09",
          debounceMs: 1000,
          idleMs: 1000,
          onWordCount,
        },
      }),
    };
  }

  it("renders the block time on the block", () => {
    const { container } = renderDay("<!-- hibiki: 09:14 -->\n# Day");

    const element = container.querySelector("[data-time]");
    expect(element?.getAttribute("data-time")).toBe("09:14");
  });

  // The time is an absolutely positioned `::before` with `left: 0`, so it sits
  // on the block's own top border. That only works when the block is the
  // containing block for its pseudo-element. A static block pushes the pill up
  // to `.ProseMirror` (which Tiptap gives `position: relative`), so every pill
  // piles onto the top-left corner and only the first block shows one.
  it("anchors each block time to its own block, not the editor root", () => {
    const { container } = renderDay(
      "<!-- hibiki: 09:00 -->\nFirst\n\n<!-- hibiki: 10:30 -->\nSecond\n\n<!-- hibiki: 22:05 -->\nThird",
    );

    const blocks = Array.from(container.querySelectorAll("[data-hibiki-block]"));
    expect(blocks.map((block) => block.getAttribute("data-time"))).toEqual([
      "09:00",
      "10:30",
      "22:05",
    ]);
    for (const block of blocks) {
      expect(getComputedStyle(block).position).toBe("relative");
    }
  });

  // The divide is the block's own top border and the pill is that block's
  // ::before. jsdom cannot compute pseudo-element styles, so these tests pin
  // the border and the anchor; the pill's geometry is checked by eye in dev.
  it("draws the divide on every timed block", () => {
    const { container } = renderDay(
      "<!-- hibiki: 09:00 -->\nFirst\n\n<!-- hibiki: 10:30 -->\nSecond",
    );

    const blocks = Array.from(container.querySelectorAll("[data-hibiki-block]"));
    expect(blocks).toHaveLength(2);
    for (const block of blocks) {
      expect(getComputedStyle(block).borderTopWidth).toBe("1px");
    }
  });

  it("draws the divide whatever the block's first child is", () => {
    const { container } = renderDay(
      "<!-- hibiki: 09:00 -->\n## Heading block\n\n<!-- hibiki: 10:00 -->\n- list block",
    );

    const blocks = Array.from(container.querySelectorAll("[data-hibiki-block]"));
    expect(blocks).toHaveLength(2);
    for (const block of blocks) {
      expect(getComputedStyle(block).borderTopWidth).toBe("1px");
      expect(getComputedStyle(block).position).toBe("relative");
    }
  });

  it("draws no divide on text without a time", () => {
    const { container } = renderDay("Untimed lead\n\n<!-- hibiki: 09:00 -->\nTimed");

    const lead = container.querySelector(".ProseMirror > p");
    expect(lead?.getAttribute("data-time")).toBeNull();
    expect(getComputedStyle(lead as Element).borderTopWidth).not.toBe("1px");

    const blocks = Array.from(container.querySelectorAll("[data-hibiki-block]"));
    expect(blocks).toHaveLength(1);
    expect(getComputedStyle(blocks[0]).borderTopWidth).toBe("1px");
  });

  it("reserves no left margin for the time", () => {
    const { container } = renderDay("<!-- hibiki: 09:14 -->\nDay");

    const host = container.querySelector(".editor-host") as HTMLElement;
    expect(getComputedStyle(host).paddingLeft).toBe("");
  });

  // The placeholder is a ProseMirror node decoration, so it lives on the empty
  // textblock itself and flows where the caret sits. As a plain sibling of
  // `.editor-mount` it was pushed below the whole 60vh writing area instead.
  it("marks the empty first paragraph as the placeholder target", () => {
    const { container } = renderDay("");

    const placeholder = container.querySelector(".ProseMirror p[data-placeholder]");
    expect(placeholder?.getAttribute("data-placeholder")).toBe("Write about your day.");
    expect(placeholder?.classList.contains("is-empty")).toBe(true);
    expect(placeholder?.textContent).toBe("");
  });

  it("leaves the day's own paragraphs unmarked once they have text", () => {
    const { container } = renderDay("Today I wrote a note.");

    expect(container.querySelector("[data-placeholder]")).toBeNull();
  });

  // The extension joins blocks with a space, so words across a block boundary
  // never merge, and the `<!-- hibiki: HH:MM -->` marker is an attribute, so
  // it never reaches the text.
  it("reports the words of every block", async () => {
    const { onWordCount } = renderDay(
      "<!-- hibiki: 09:00 -->\nFirst block here\n\n<!-- hibiki: 10:30 -->\nSecond one, ok?",
    );

    await waitFor(() => {
      expect(onWordCount).toHaveBeenCalledWith(6);
    });
  });

  it("reports no words for an empty day", async () => {
    const { onWordCount } = renderDay("");

    await waitFor(() => {
      expect(onWordCount).toHaveBeenCalledWith(0);
    });
  });

  it("counts untimed text above the first block", async () => {
    const { onWordCount } = renderDay("Some text that predates the app.");

    await waitFor(() => {
      expect(onWordCount).toHaveBeenCalledWith(6);
    });
  });

  it("counts the text inside a heading block and a list block", async () => {
    const { onWordCount } = renderDay(
      "<!-- hibiki: 09:00 -->\n## Heading block\n\n<!-- hibiki: 10:00 -->\n- one\n- two",
    );

    await waitFor(() => {
      expect(onWordCount).toHaveBeenCalledWith(4);
    });
  });
});
