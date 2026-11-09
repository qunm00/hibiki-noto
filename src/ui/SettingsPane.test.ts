import { fireEvent, render } from "@testing-library/svelte/svelte5";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppSettings } from "../services/settings";
import SettingsPane from "./SettingsPane.svelte";

const { saveSettingsMock } = vi.hoisted(() => ({ saveSettingsMock: vi.fn() }));

vi.mock("../services/settings", () => ({
  saveSettings: saveSettingsMock,
}));

describe("SettingsPane", () => {
  beforeEach(() => {
    saveSettingsMock.mockReset();
  });

  const settings: AppSettings = {
    journalDir: "/tmp/j",
    debounceMs: 1000,
    idleMs: 300000,
  };

  it("renders the current debounce and idle values", () => {
    const { getByLabelText } = render(SettingsPane, {
      props: { settings, onChangeFolder: vi.fn() },
    });

    expect((getByLabelText("Debounce (ms)") as HTMLInputElement).value).toBe("1000");
    expect((getByLabelText("Idle (ms)") as HTMLInputElement).value).toBe("300000");
  });

  it("saves edited values", async () => {
    saveSettingsMock.mockResolvedValue(undefined);
    const { getByLabelText } = render(SettingsPane, {
      props: { settings, onChangeFolder: vi.fn() },
    });

    const input = getByLabelText("Debounce (ms)") as HTMLInputElement;
    await fireEvent.input(input, { target: { value: "500" } });
    await fireEvent.change(input);

    expect(saveSettingsMock).toHaveBeenCalledWith({
      journalDir: "/tmp/j",
      debounceMs: 500,
      idleMs: 300000,
    });
  });

  it("offers a change-folder action", async () => {
    const onChangeFolder = vi.fn();
    const { getByText } = render(SettingsPane, { props: { settings, onChangeFolder } });

    await fireEvent.click(getByText("Change folder"));
    expect(onChangeFolder).toHaveBeenCalled();
  });
});
