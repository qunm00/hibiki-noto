import { render } from "@testing-library/svelte/svelte5";
import { describe, expect, it, vi } from "vitest";
import type { Journal } from "../services/journal";
import EditorHost from "./EditorHost.svelte";

function makeJournal(): Journal {
  return {
    pickFolder: vi.fn().mockResolvedValue(null),
    readDay: vi.fn().mockResolvedValue(""),
    writeDay: vi.fn().mockResolvedValue(undefined),
    listDays: vi.fn().mockResolvedValue([]),
    normalizeLayout: vi.fn().mockResolvedValue(undefined),
  };
}

describe("EditorHost", () => {
  function renderDay(content: string) {
    return render(EditorHost, {
      props: {
        content,
        journal: makeJournal(),
        date: "2026-11-09",
        debounceMs: 1000,
        idleMs: 1000,
      },
    });
  }

  it("renders the block time in the margin", () => {
    const { container } = renderDay("<!-- hibiki: 09:14 -->\n# Day");

    const element = container.querySelector("[data-time]");
    expect(element?.getAttribute("data-time")).toBe("09:14");
  });

  // The stamp is an absolutely positioned `::before` with `top: 0` and
  // `right: 100%`. That only lands beside its own block when the block is the
  // containing block for its pseudo-element. A static block pushes the stamp up
  // to `.ProseMirror` (which Tiptap gives `position: relative`), so every stamp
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

  it("shows the empty-state placeholder for a blank day", () => {
    const { getByText } = render(EditorHost, {
      props: {
        content: "",
        journal: makeJournal(),
        date: "2026-11-09",
        debounceMs: 1000,
        idleMs: 1000,
      },
    });

    expect(getByText("Write about your day.")).toBeInTheDocument();
  });
});
