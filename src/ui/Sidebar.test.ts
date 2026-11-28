import { fireEvent, render, screen } from "@testing-library/svelte/svelte5";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { todayYmd } from "../domain/dateTime";
import type { Journal } from "../services/journal";
import Sidebar from "./Sidebar.svelte";

function makeJournal(days: string[]): Journal {
  return {
    pickFolder: vi.fn().mockResolvedValue(null),
    readDay: vi.fn().mockResolvedValue(""),
    writeDay: vi.fn().mockResolvedValue(undefined),
    ensureDay: vi.fn().mockResolvedValue(false),
    listDays: vi.fn().mockResolvedValue(days),
    normalizeLayout: vi.fn().mockResolvedValue(undefined),
  };
}

describe("Sidebar", () => {
  it("opens settings from the footer button", async () => {
    const journal = makeJournal([]);
    const onOpenSettings = vi.fn();
    const { findByRole } = render(Sidebar, {
      props: {
        journal,
        openDate: "2026-11-09",
        onOpen: vi.fn(),
        onOpenSettings,
        onChangeFolder: vi.fn(),
      },
    });

    const gear = await findByRole("button", { name: "Settings" });
    await fireEvent.click(gear);

    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it("renders the tree, expands the open day's branch, and opens on click", async () => {
    const journal = makeJournal(["2026-11-09", "2026-11-08", "2026-10-01", "2025-12-31"]);
    const onOpen = vi.fn();
    const { findByRole, getByRole } = render(Sidebar, {
      props: {
        journal,
        openDate: "2026-11-09",
        onOpen,
        onOpenSettings: vi.fn(),
        onChangeFolder: vi.fn(),
      },
    });

    const today = getByRole("button", { name: "Today" });
    await fireEvent.click(today);
    expect(onOpen).toHaveBeenCalledWith(todayYmd());

    const leaf = await findByRole("button", { name: "Mon 09" });
    expect(leaf).toHaveClass("open");

    expect(screen.queryByRole("button", { name: "Thu 01" })).not.toBeInTheDocument();

    await fireEvent.click(await findByRole("button", { name: "Sun 08" }));
    expect(onOpen).toHaveBeenCalledWith("2026-11-08");
  });

  it("renders every node as a sibling row in one list", async () => {
    const journal = makeJournal(["2026-11-09", "2026-11-08", "2025-12-31"]);
    const { findByRole, getByRole } = render(Sidebar, {
      props: {
        journal,
        openDate: "2026-11-09",
        onOpen: vi.fn(),
        onOpenSettings: vi.fn(),
        onChangeFolder: vi.fn(),
      },
    });

    const year = await findByRole("button", { name: "2026" });
    const month = await findByRole("button", { name: "November" });
    const day = await findByRole("button", { name: "Mon 09" });

    expect(day.parentElement).toBe(year.parentElement);
    expect(month.parentElement).toBe(year.parentElement);
    expect(day).toHaveClass("row");
    expect(day).toHaveClass("open");
    expect(getByRole("button", { name: "Today" })).toBeInTheDocument();
  });

  it("opens the folder picker from the footer button", async () => {
    const journal = makeJournal([]);
    const onChangeFolder = vi.fn();
    const { findByRole } = render(Sidebar, {
      props: {
        journal,
        openDate: "2026-11-09",
        onOpen: vi.fn(),
        onOpenSettings: vi.fn(),
        onChangeFolder,
      },
    });

    await fireEvent.click(await findByRole("button", { name: "Change folder" }));

    expect(onChangeFolder).toHaveBeenCalledTimes(1);
  });

  // Both footer buttons are icon buttons, so only the names make them usable.
  it("reaches both footer buttons with Tab, by name", async () => {
    const journal = makeJournal([]);
    const { findByRole, getByRole } = render(Sidebar, {
      props: {
        journal,
        openDate: "2026-11-09",
        onOpen: vi.fn(),
        onOpenSettings: vi.fn(),
        onChangeFolder: vi.fn(),
      },
    });

    const folder = await findByRole("button", { name: "Change folder" });
    await userEvent.tab();
    expect(getByRole("button", { name: "Today" })).toHaveFocus();
    await userEvent.tab();
    expect(folder).toHaveFocus();
    await userEvent.tab();
    expect(getByRole("button", { name: "Settings" })).toHaveFocus();
  });
});
