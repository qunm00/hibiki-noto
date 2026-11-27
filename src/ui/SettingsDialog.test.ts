import { fireEvent, render } from "@testing-library/svelte/svelte5";
import { tick } from "svelte";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppSettings } from "../services/settings";
import SettingsDialog from "./SettingsDialog.svelte";

const settings: AppSettings = {
  journalDir: "/tmp/j",
  debounceMs: 1000,
  idleMs: 300_000,
};

function renderDialog(overrides: Record<string, unknown> = {}) {
  const onSave = vi.fn().mockResolvedValue(undefined);
  const onClose = vi.fn();
  const result = render(SettingsDialog, {
    props: {
      settings,
      recenterKey: 0,
      onSave,
      onClose,
      ...overrides,
    },
  });
  return { ...result, onSave, onClose };
}

/** Dispatches the pointer event the component listens for. jsdom has no PointerEvent class. */
function pointer(
  type: "pointerdown" | "pointermove" | "pointerup",
  x: number,
  y: number,
  on: EventTarget,
) {
  on.dispatchEvent(
    new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 }),
  );
}

describe("SettingsDialog", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("shows the journal folder path", () => {
    const { getByText } = renderDialog();
    expect(getByText("/tmp/j")).toHaveAttribute("title", "/tmp/j");
  });

  it("shows a missing folder as a plain message", () => {
    const { getByText } = renderDialog({ settings: { ...settings, journalDir: null } });
    expect(getByText("No folder chosen")).toBeInTheDocument();
  });

  it("shows the two timings in seconds and minutes", () => {
    const { getByLabelText } = renderDialog();
    expect(getByLabelText("Debounced autosave")).toHaveValue(1);
    expect(getByLabelText("New block after a pause")).toHaveValue(5);
  });

  it("saves a new debounce in milliseconds", async () => {
    const { getByLabelText, onSave } = renderDialog();
    const input = getByLabelText("Debounced autosave");

    await fireEvent.input(input, { target: { value: "2" } });
    await fireEvent.change(input);

    expect(onSave).toHaveBeenCalledWith({ ...settings, debounceMs: 2000 });
  });

  it("saves a new idle time in milliseconds and keeps the folder", async () => {
    const { getByLabelText, onSave } = renderDialog();
    const input = getByLabelText("New block after a pause");

    await fireEvent.input(input, { target: { value: "10" } });
    await fireEvent.change(input);

    expect(onSave).toHaveBeenCalledWith({ ...settings, idleMs: 600_000 });
  });

  it("clamps a debounce that is below one second", async () => {
    const { getByLabelText, onSave } = renderDialog();
    const input = getByLabelText("Debounced autosave");

    await fireEvent.input(input, { target: { value: "0.5" } });
    await fireEvent.change(input);

    expect(onSave).toHaveBeenCalledWith({ ...settings, debounceMs: 1000 });
  });

  it("clamps a debounce that is above sixty seconds", async () => {
    const { getByLabelText, onSave } = renderDialog();
    const input = getByLabelText("Debounced autosave");

    await fireEvent.input(input, { target: { value: "120" } });
    await fireEvent.change(input);

    expect(onSave).toHaveBeenCalledWith({ ...settings, debounceMs: 60_000 });
  });

  it("restores the default timings and keeps the folder", async () => {
    const { getByRole, onSave } = renderDialog({
      settings: { journalDir: "/tmp/j", debounceMs: 5000, idleMs: 600_000 },
    });

    await fireEvent.click(getByRole("button", { name: "Restore defaults" }));

    expect(onSave).toHaveBeenCalledWith({
      journalDir: "/tmp/j",
      debounceMs: 1000,
      idleMs: 300_000,
    });
  });

  // The folder moves to the sidebar footer, so the dialog shows the path only.
  it("shows the path without a folder button", () => {
    const { getByText, queryByRole } = renderDialog();

    expect(getByText("/tmp/j")).toHaveAttribute("title", "/tmp/j");
    expect(queryByRole("button", { name: "Change folder" })).not.toBeInTheDocument();
  });

  it("closes from the close button", async () => {
    const { getByRole, onClose } = renderDialog();
    await fireEvent.click(getByRole("button", { name: "Close settings" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes on Escape", async () => {
    const { onClose } = renderDialog();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await tick();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("is a labelled dialog", () => {
    const { getByRole } = renderDialog();
    expect(getByRole("dialog", { name: "Settings" })).toBeInTheDocument();
  });

  it("moves when the title bar is dragged", async () => {
    const { getByRole, container } = renderDialog();
    const dialog = getByRole("dialog");
    const bar = container.querySelector(".titlebar");
    if (bar === null) {
      throw new Error("no title bar");
    }

    pointer("pointerdown", 10, 10, bar);
    pointer("pointermove", 40, 30, window);
    await tick();
    expect(dialog.getAttribute("style")).toContain("--drag-x: 30px");
    expect(dialog.getAttribute("style")).toContain("--drag-y: 20px");

    pointer("pointerup", 40, 30, window);
    pointer("pointermove", 100, 100, window);
    await tick();
    expect(dialog.getAttribute("style")).toContain("--drag-x: 30px");
  });

  it("returns to the center when the gear is pressed again", async () => {
    const { getByRole, container, rerender } = renderDialog();
    const dialog = getByRole("dialog");
    const bar = container.querySelector(".titlebar");
    if (bar === null) {
      throw new Error("no title bar");
    }

    pointer("pointerdown", 0, 0, bar);
    pointer("pointermove", 200, 150, window);
    pointer("pointerup", 200, 150, window);
    await tick();
    expect(dialog.getAttribute("style")).toContain("--drag-x: 200px");

    await rerender({ recenterKey: 1 });
    await tick();

    expect(dialog.getAttribute("style")).toContain("--drag-x: 0px");
    expect(dialog.getAttribute("style")).toContain("--drag-y: 0px");
  });

  it("shows a save that the parent applied", async () => {
    const { getByLabelText, rerender } = renderDialog();
    const input = getByLabelText("Debounced autosave");

    await fireEvent.input(input, { target: { value: "9" } });
    await fireEvent.change(input);
    await rerender({ settings: { ...settings, debounceMs: 9000 } });

    expect(getByLabelText("Debounced autosave")).toHaveValue(9);
  });
});
