import { beforeEach, describe, expect, it, vi } from "vitest";

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }));

vi.mock("@tauri-apps/api/core", () => ({ invoke: invokeMock }));

import { createJournal } from "./journal";

describe("createJournal", () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it("readDay forwards journal_read_day with the date", async () => {
    invokeMock.mockResolvedValue("content");
    const result = await createJournal().readDay("2026-11-09");
    expect(invokeMock).toHaveBeenCalledWith("journal_read_day", { date: "2026-11-09" });
    expect(result).toBe("content");
  });

  it("writeDay forwards journal_write_day with date and content", async () => {
    invokeMock.mockResolvedValue(undefined);
    await createJournal().writeDay("2026-11-09", "text");
    expect(invokeMock).toHaveBeenCalledWith("journal_write_day", {
      date: "2026-11-09",
      content: "text",
    });
  });

  it("ensureDay forwards journal_ensure_day with the date and returns the flag", async () => {
    invokeMock.mockResolvedValue(true);
    const result = await createJournal().ensureDay("2026-11-09");
    expect(invokeMock).toHaveBeenCalledWith("journal_ensure_day", { date: "2026-11-09" });
    expect(result).toBe(true);
  });

  it("listDays forwards journal_list_days and returns the list", async () => {
    invokeMock.mockResolvedValue(["2026-11-09", "2026-11-10"]);
    const result = await createJournal().listDays();
    expect(invokeMock).toHaveBeenCalledWith("journal_list_days");
    expect(result).toEqual(["2026-11-09", "2026-11-10"]);
  });

  it("normalizeLayout invokes journal_normalize_layout with no payload", async () => {
    invokeMock.mockResolvedValue(undefined);
    await createJournal().normalizeLayout();
    expect(invokeMock).toHaveBeenCalledWith("journal_normalize_layout");
  });

  it("pickFolder forwards journal_pick_folder and returns null on cancel", async () => {
    invokeMock.mockResolvedValue(null);
    const result = await createJournal().pickFolder();
    expect(invokeMock).toHaveBeenCalledWith("journal_pick_folder");
    expect(result).toBeNull();
  });
});
