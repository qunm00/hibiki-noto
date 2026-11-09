import { fireEvent, render } from "@testing-library/svelte/svelte5";
import { describe, expect, it, vi } from "vitest";
import type { Journal } from "../services/journal";
import DayPicker from "./DayPicker.svelte";

function makeJournal(days: string[]): Journal {
  return {
    pickFolder: vi.fn().mockResolvedValue(null),
    readDay: vi.fn().mockResolvedValue(""),
    writeDay: vi.fn().mockResolvedValue(undefined),
    listDays: vi.fn().mockResolvedValue(days),
  };
}

describe("DayPicker", () => {
  it("renders the day list and emits the chosen date", async () => {
    const journal = makeJournal(["2026-11-09", "2026-11-10"]);
    const onOpen = vi.fn();
    const { findByText } = render(DayPicker, { props: { journal, onOpen } });

    const button = await findByText("2026-11-10");
    await fireEvent.click(button);

    expect(onOpen).toHaveBeenCalledWith("2026-11-10");
  });
});
