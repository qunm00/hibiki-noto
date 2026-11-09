import { render, screen } from "@testing-library/svelte/svelte5";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { loadSettingsMock, saveSettingsMock, journalMock } = vi.hoisted(() => ({
  loadSettingsMock: vi.fn(),
  saveSettingsMock: vi.fn(),
  journalMock: {
    pickFolder: vi.fn(),
    readDay: vi.fn(),
    writeDay: vi.fn(),
    listDays: vi.fn(),
    normalizeLayout: vi.fn(),
  },
}));

vi.mock("./services/settings", () => ({
  loadSettings: loadSettingsMock,
  saveSettings: saveSettingsMock,
}));

vi.mock("./services/journal", () => ({
  createJournal: () => journalMock,
}));

import App from "./App.svelte";
import { todayYmd } from "./domain/dateTime";

/** The friendly form of a `YYYY-MM-DD` day, read as a local date. */
function friendly(ymd: string): string {
  const [year, month, day] = ymd.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}

describe("App", () => {
  beforeEach(() => {
    loadSettingsMock.mockReset();
    saveSettingsMock.mockReset();
    journalMock.pickFolder.mockReset();
    journalMock.readDay.mockReset();
    journalMock.writeDay.mockReset();
    journalMock.listDays.mockReset();
    journalMock.listDays.mockResolvedValue([]);
    journalMock.normalizeLayout.mockReset();
  });

  it("shows the pick-folder prompt on first launch", async () => {
    loadSettingsMock.mockResolvedValue({
      journalDir: null,
      debounceMs: 1000,
      idleMs: 300000,
    });
    saveSettingsMock.mockResolvedValue(undefined);
    journalMock.readDay.mockResolvedValue("");

    const { findByText } = render(App);
    expect(await findByText("Choose a folder for your journal.")).toBeInTheDocument();
  });

  it("opens today's editor once a folder is set", async () => {
    loadSettingsMock.mockResolvedValue({
      journalDir: "/tmp/j",
      debounceMs: 1000,
      idleMs: 300000,
    });
    saveSettingsMock.mockResolvedValue(undefined);
    journalMock.readDay.mockResolvedValue("");

    const { findByText } = render(App);
    expect(await findByText("Write about your day.")).toBeInTheDocument();
    expect(journalMock.normalizeLayout).toHaveBeenCalledTimes(1);
  });

  it("shows the open day's date in the header", async () => {
    loadSettingsMock.mockResolvedValue({
      journalDir: "/tmp/j",
      debounceMs: 1000,
      idleMs: 300000,
    });
    saveSettingsMock.mockResolvedValue(undefined);
    journalMock.readDay.mockResolvedValue("");

    const { findByRole } = render(App);
    const heading = await findByRole("heading", { level: 1 });
    expect(heading).toHaveTextContent(friendly(todayYmd()));
  });

  it("moves the header date when another day opens", async () => {
    loadSettingsMock.mockResolvedValue({
      journalDir: "/tmp/j",
      debounceMs: 1000,
      idleMs: 300000,
    });
    saveSettingsMock.mockResolvedValue(undefined);
    journalMock.readDay.mockResolvedValue("");
    journalMock.listDays.mockResolvedValue(["2026-11-08"]);

    const { findByRole, getByRole } = render(App);
    await findByRole("heading", { level: 1 });
    expect(screen.queryByRole("button", { name: "Open day" })).not.toBeInTheDocument();
    await userEvent.click(await findByRole("button", { name: "Sun 08" }));

    expect(getByRole("heading", { level: 1 })).toHaveTextContent(friendly("2026-11-08"));
  });
});
