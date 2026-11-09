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
  };
}

describe("EditorHost", () => {
  it("renders the block time in the margin", () => {
    const { container } = render(EditorHost, {
      props: {
        content: "<!-- hibiki: 09:14 -->\n# Day",
        journal: makeJournal(),
        date: "2026-11-09",
        debounceMs: 1000,
        idleMs: 1000,
      },
    });

    const element = container.querySelector("[data-time]");
    expect(element?.getAttribute("data-time")).toBe("09:14");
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
