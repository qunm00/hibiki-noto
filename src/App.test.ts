import { render } from "@testing-library/svelte/svelte5";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { loadSettingsMock, saveSettingsMock, journalMock } = vi.hoisted(() => ({
  loadSettingsMock: vi.fn(),
  saveSettingsMock: vi.fn(),
  journalMock: {
    pickFolder: vi.fn(),
    readDay: vi.fn(),
    writeDay: vi.fn(),
    listDays: vi.fn(),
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

describe("App", () => {
  beforeEach(() => {
    loadSettingsMock.mockReset();
    saveSettingsMock.mockReset();
    journalMock.pickFolder.mockReset();
    journalMock.readDay.mockReset();
    journalMock.writeDay.mockReset();
    journalMock.listDays.mockReset();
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
  });
});
