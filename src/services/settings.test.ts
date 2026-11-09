import { beforeEach, describe, expect, it, vi } from "vitest";

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }));

vi.mock("@tauri-apps/api/core", () => ({ invoke: invokeMock }));

import { loadSettings, saveSettings } from "./settings";

describe("settings service", () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it("loadSettings forwards settings_get and maps an unset folder to null", async () => {
    invokeMock.mockResolvedValue({ journalDir: null, debounceMs: 1000, idleMs: 300000 });
    const result = await loadSettings();
    expect(invokeMock).toHaveBeenCalledWith("settings_get");
    expect(result).toEqual({ journalDir: null, debounceMs: 1000, idleMs: 300000 });
  });

  it("saveSettings forwards settings_set with the settings payload", async () => {
    invokeMock.mockResolvedValue(undefined);
    const settings = { journalDir: "/tmp/j", debounceMs: 500, idleMs: 60000 };
    await saveSettings(settings);
    expect(invokeMock).toHaveBeenCalledWith("settings_set", { settings });
  });
});
