import { render, screen } from "@testing-library/svelte/svelte5";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { formatDateLong } from "../domain/dateTime";
import MissingTodayBar from "./MissingTodayBar.svelte";

describe("MissingTodayBar", () => {
  it("names the date in words and offers both controls", () => {
    render(MissingTodayBar, {
      today: "2026-11-28",
      onCreate: vi.fn(),
      onDismiss: vi.fn(),
    });

    expect(
      screen.getByText(`There is no note for ${formatDateLong("2026-11-28")}.`),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create today's note" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Dismiss" })).toBeInTheDocument();
  });

  it("reports a create click", async () => {
    const onCreate = vi.fn();
    render(MissingTodayBar, { today: "2026-11-28", onCreate, onDismiss: vi.fn() });

    await userEvent.click(screen.getByRole("button", { name: "Create today's note" }));

    expect(onCreate).toHaveBeenCalledTimes(1);
  });

  it("reports a dismiss click", async () => {
    const onDismiss = vi.fn();
    render(MissingTodayBar, { today: "2026-11-28", onCreate: vi.fn(), onDismiss });

    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
