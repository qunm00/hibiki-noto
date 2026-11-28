import { fireEvent, render, screen, waitFor } from "@testing-library/svelte/svelte5";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { loadSettingsMock, saveSettingsMock, journalMock, timingCalls } = vi.hoisted(
  () => ({
    loadSettingsMock: vi.fn(),
    saveSettingsMock: vi.fn(),
    timingCalls: [] as Array<{ debounceMs: number; idleMs: number }>,
    journalMock: {
      pickFolder: vi.fn(),
      readDay: vi.fn(),
      writeDay: vi.fn(),
      ensureDay: vi.fn(),
      listDays: vi.fn(),
      normalizeLayout: vi.fn(),
    },
  }),
);

vi.mock("./services/settings", () => ({
  loadSettings: loadSettingsMock,
  saveSettings: saveSettingsMock,
}));

vi.mock("./services/journal", () => ({
  createJournal: () => journalMock,
}));

// Records the timings that reach the live session, so a test can tell a
// pushed timing apart from one that only lands on the next launch.
vi.mock("./editor/blockSession", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./editor/blockSession")>();
  return {
    createBlockSession: (args: Parameters<typeof actual.createBlockSession>[0]) => {
      const session = actual.createBlockSession(args);
      const setTimings = session.setTimings;
      session.setTimings = (next) => {
        timingCalls.push(next);
        setTimings(next);
      };
      return session;
    },
  };
});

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
    timingCalls.length = 0;
    journalMock.pickFolder.mockReset();
    journalMock.readDay.mockReset();
    journalMock.writeDay.mockReset();
    journalMock.ensureDay.mockReset();
    journalMock.ensureDay.mockResolvedValue(false);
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

    const { container } = render(App);
    await waitFor(() => {
      expect(
        container.querySelector(
          '.ProseMirror p[data-placeholder="Write about your day."]',
        ),
      ).toBeInTheDocument();
    });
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

  it("creates today's note on launch, before reading it", async () => {
    withFolder();

    render(App);

    await waitFor(() => expect(journalMock.ensureDay).toHaveBeenCalledWith(todayYmd()));
    expect(journalMock.ensureDay.mock.invocationCallOrder[0]).toBeLessThan(
      journalMock.readDay.mock.invocationCallOrder[0],
    );
  });

  it("does not create a note when no folder is set", async () => {
    loadSettingsMock.mockResolvedValue({
      journalDir: null,
      debounceMs: 1000,
      idleMs: 300_000,
    });
    journalMock.readDay.mockResolvedValue("");

    render(App);
    await screen.findByText("Choose a folder for your journal.");

    expect(journalMock.ensureDay).not.toHaveBeenCalled();
  });

  it("does not create a note when another day opens", async () => {
    withFolder();
    journalMock.listDays.mockResolvedValue(["2026-11-08"]);

    const { findByRole } = render(App);
    await userEvent.click(await findByRole("button", { name: "Sun 08" }));

    expect(journalMock.ensureDay).toHaveBeenCalledTimes(1);
    expect(journalMock.ensureDay).toHaveBeenCalledWith(todayYmd());
  });

  it("creates today's note when the Today button is pressed", async () => {
    withFolder();
    journalMock.listDays.mockResolvedValue(["2026-11-08"]);

    const { findByRole } = render(App);
    await userEvent.click(await findByRole("button", { name: "Sun 08" }));
    await userEvent.click(await findByRole("button", { name: "Today" }));

    expect(journalMock.ensureDay).toHaveBeenCalledTimes(2);
    expect(journalMock.ensureDay).toHaveBeenLastCalledWith(todayYmd());
  });

  it("hides the bar on today's page", async () => {
    withFolder();

    const { findByRole } = render(App);
    await findByRole("heading", { level: 1 });

    expect(
      screen.queryByText(`There is no note for ${friendly(todayYmd())}.`),
    ).not.toBeInTheDocument();
  });

  it("shows the bar on another day while today's note is missing", async () => {
    withFolder();
    journalMock.listDays.mockResolvedValue(["2026-11-08"]);

    const { findByRole, findByText } = render(App);
    await userEvent.click(await findByRole("button", { name: "Sun 08" }));

    expect(
      await findByText(`There is no note for ${friendly(todayYmd())}.`),
    ).toBeInTheDocument();
  });

  it("hides the bar when today's note exists", async () => {
    withFolder();
    journalMock.listDays.mockResolvedValue(["2026-11-08", todayYmd()]);

    const { findByRole } = render(App);
    await userEvent.click(await findByRole("button", { name: "Sun 08" }));

    expect(
      screen.queryByText(`There is no note for ${friendly(todayYmd())}.`),
    ).not.toBeInTheDocument();
  });

  it("hides the bar after a dismiss", async () => {
    withFolder();
    journalMock.listDays.mockResolvedValue(["2026-11-07", "2026-11-08"]);

    const { findByRole } = render(App);
    await userEvent.click(await findByRole("button", { name: "Sun 08" }));
    await userEvent.click(await findByRole("button", { name: "Dismiss" }));
    await userEvent.click(await findByRole("button", { name: "Sat 07" }));

    expect(
      screen.queryByText(`There is no note for ${friendly(todayYmd())}.`),
    ).not.toBeInTheDocument();
  });

  it("creates today's note from the bar and opens today", async () => {
    withFolder();
    journalMock.listDays.mockResolvedValue(["2026-11-08"]);
    journalMock.ensureDay.mockResolvedValue(true);

    const { findByRole, getByRole } = render(App);
    await userEvent.click(await findByRole("button", { name: "Sun 08" }));
    await userEvent.click(await findByRole("button", { name: "Create today's note" }));

    expect(journalMock.ensureDay).toHaveBeenLastCalledWith(todayYmd());
    expect(getByRole("heading", { level: 1 })).toHaveTextContent(friendly(todayYmd()));
  });

  it("keeps the page when the create fails", async () => {
    withFolder();
    journalMock.listDays.mockResolvedValue(["2026-11-08"]);
    journalMock.ensureDay
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error("permission denied"));

    const { findByRole, getByRole } = render(App);
    await userEvent.click(await findByRole("button", { name: "Sun 08" }));
    await userEvent.click(await findByRole("button", { name: "Create today's note" }));

    expect(getByRole("heading", { level: 1 })).toHaveTextContent(friendly("2026-11-08"));
  });

  function withFolder(): void {
    loadSettingsMock.mockResolvedValue({
      journalDir: "/tmp/j",
      debounceMs: 1000,
      idleMs: 300_000,
    });
    saveSettingsMock.mockResolvedValue(undefined);
    journalMock.readDay.mockResolvedValue("");
  }

  it("keeps settings out of the day header", async () => {
    withFolder();

    const { findByRole } = render(App);
    await findByRole("heading", { level: 1 });

    const header = document.querySelector("header");
    expect(header?.querySelector("button")).toBeNull();
  });

  it("opens the settings dialog from the sidebar gear", async () => {
    withFolder();

    const { findByRole } = render(App);
    await userEvent.click(await findByRole("button", { name: "Settings" }));

    expect(await findByRole("dialog", { name: "Settings" })).toBeInTheDocument();
  });

  it("closes the settings dialog on Escape", async () => {
    withFolder();

    const { findByRole, queryByRole } = render(App);
    await userEvent.click(await findByRole("button", { name: "Settings" }));
    await findByRole("dialog", { name: "Settings" });

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));

    await waitFor(() => {
      expect(queryByRole("dialog", { name: "Settings" })).not.toBeInTheDocument();
    });
  });

  it("recenters an open dialog instead of closing it", async () => {
    withFolder();

    const { findByRole } = render(App);
    const gear = await findByRole("button", { name: "Settings" });
    await userEvent.click(gear);
    const dialog = await findByRole("dialog", { name: "Settings" });
    expect(dialog.getAttribute("style")).toContain("--drag-x: 0px");

    await userEvent.click(gear);

    expect(await findByRole("dialog", { name: "Settings" })).toBeInTheDocument();
  });

  it("saves a new debounce and reopens with it", async () => {
    withFolder();
    const { findByRole, getByRole, getByLabelText } = render(App);

    await userEvent.click(await findByRole("button", { name: "Settings" }));
    const input = getByLabelText("Debounced autosave");
    await fireEvent.input(input, { target: { value: "2" } });
    await fireEvent.change(input);

    await waitFor(() => {
      expect(saveSettingsMock).toHaveBeenCalledWith({
        journalDir: "/tmp/j",
        debounceMs: 2000,
        idleMs: 300_000,
      });
    });

    await userEvent.click(getByRole("button", { name: "Close settings" }));
    await userEvent.click(getByRole("button", { name: "Settings" }));

    expect(getByLabelText("Debounced autosave")).toHaveValue(2);
  });

  it("normalizes out-of-range timings from the settings file", async () => {
    loadSettingsMock.mockResolvedValue({
      journalDir: "/tmp/j",
      debounceMs: 0,
      idleMs: 0,
    });
    saveSettingsMock.mockResolvedValue(undefined);
    journalMock.readDay.mockResolvedValue("");

    const { findByRole, getByLabelText } = render(App);
    await userEvent.click(await findByRole("button", { name: "Settings" }));

    expect(getByLabelText("Debounced autosave")).toHaveValue(1);
    expect(getByLabelText("New block after a pause")).toHaveValue(1);
  });

  it("keeps the editor mounted when a timing changes", async () => {
    withFolder();
    const { findByRole, getByLabelText, container } = render(App);
    await findByRole("heading", { level: 1 });
    const before = container.querySelector(".ProseMirror");
    expect(before).not.toBeNull();

    await userEvent.click(await findByRole("button", { name: "Settings" }));
    const input = getByLabelText("Debounced autosave");
    await fireEvent.input(input, { target: { value: "2" } });
    await fireEvent.change(input);

    await waitFor(() => {
      expect(saveSettingsMock).toHaveBeenCalledWith({
        journalDir: "/tmp/j",
        debounceMs: 2000,
        idleMs: 300_000,
      });
    });

    expect(container.querySelector(".ProseMirror")).toBe(before);
  });

  it("pushes a new timing into the live session", async () => {
    withFolder();
    const { findByRole, getByLabelText } = render(App);
    await findByRole("heading", { level: 1 });

    await userEvent.click(await findByRole("button", { name: "Settings" }));
    const input = getByLabelText("Debounced autosave");
    await fireEvent.input(input, { target: { value: "2" } });
    await fireEvent.change(input);

    await waitFor(() => {
      expect(timingCalls).toContainEqual({
        debounceMs: 2000,
        idleMs: 300_000,
      });
    });
  });

  it("shows no words for an empty day", async () => {
    withFolder();

    const { findByText } = render(App);
    expect(await findByText("0 words")).toBeInTheDocument();
  });

  it("shows the open day's word count", async () => {
    withFolder();
    journalMock.readDay.mockResolvedValue(
      "<!-- hibiki: 09:00 -->\nFirst block here\n\n<!-- hibiki: 10:30 -->\nSecond one, ok?",
    );

    const { findByText } = render(App);
    expect(await findByText("6 words")).toBeInTheDocument();
  });

  it("shows the stamp shortcut in the status bar", async () => {
    withFolder();

    const { findByText } = render(App);
    const hint = await findByText("Ctrl/⌘+Shift+T");

    expect(hint.closest(".status-bar")).not.toBeNull();
    expect(hint.closest(".editor-scroll")).toBeNull();
  });

  // The bar belongs to the editor column, not the window: it spans the writing
  // area only, so it never sits under the sidebar.
  it("puts the bar inside the editor column and not under the sidebar", async () => {
    withFolder();

    const { findByText } = render(App);
    await findByText("0 words");

    const bar = document.querySelector(".status-bar");
    expect(bar?.closest(".editor")).not.toBeNull();
    expect(bar?.closest(".sidebar")).toBeNull();
  });

  // The editor body scrolls. A bar inside that scroller would scroll away with
  // the text, so the bar has to sit outside it and inside the editor column.
  it("keeps the bar out of the editor's scroll box", async () => {
    withFolder();

    const { findByText } = render(App);
    await findByText("0 words");

    expect(document.querySelector(".status-bar")?.closest(".editor-scroll")).toBeNull();
  });

  // The browser gives `body` an 8px margin. `main` is `height: 100vh`, so that
  // margin pushes the bottom of the page, and the bar with it, out of the
  // window and cuts the count in half.
  it("fills the window instead of overflowing it", async () => {
    withFolder();

    const { findByText } = render(App);
    await findByText("0 words");

    expect(getComputedStyle(document.body).margin).toBe("0px");
    expect(getComputedStyle(document.body).overflow).toBe("hidden");
  });

  it("opens the newest note of a picked folder", async () => {
    withFolder();
    journalMock.pickFolder.mockResolvedValue("/tmp/new");
    journalMock.listDays.mockResolvedValue(["2026-09-01", "2026-11-10"]);

    const { findByRole, getByRole } = render(App);
    await findByRole("heading", { level: 1 });
    await userEvent.click(getByRole("button", { name: "Change folder" }));

    expect(await findByRole("heading", { level: 1 })).toHaveTextContent(
      friendly("2026-11-10"),
    );
    expect(journalMock.readDay).toHaveBeenCalledWith("2026-11-10");
  });

  it("opens today when the picked folder has no note", async () => {
    withFolder();
    journalMock.pickFolder.mockResolvedValue("/tmp/new");

    const { findByRole, getByRole } = render(App);
    await findByRole("heading", { level: 1 });
    await userEvent.click(getByRole("button", { name: "Change folder" }));

    await waitFor(() => {
      expect(journalMock.readDay).toHaveBeenLastCalledWith(todayYmd());
    });
    expect(getByRole("heading", { level: 1 })).toHaveTextContent(friendly(todayYmd()));
  });

  it("opens the newest note on the first launch", async () => {
    loadSettingsMock.mockResolvedValue({
      journalDir: null,
      debounceMs: 1000,
      idleMs: 300_000,
    });
    saveSettingsMock.mockResolvedValue(undefined);
    journalMock.pickFolder.mockResolvedValue("/tmp/new");
    journalMock.listDays.mockResolvedValue(["2026-09-01", "2026-11-10"]);

    const { findByRole } = render(App);
    await userEvent.click(await findByRole("button", { name: "Choose folder" }));

    expect(await findByRole("heading", { level: 1 })).toHaveTextContent(
      friendly("2026-11-10"),
    );
  });

  // The second pick must replace the first folder's tree, not sit beside it.
  it("replaces the tree on a second pick", async () => {
    withFolder();
    let days: string[] = ["2026-09-01", "2026-11-10"];
    journalMock.listDays.mockImplementation(async () => days);
    journalMock.pickFolder.mockResolvedValue("/tmp/new");

    const { findByRole, getByRole, queryByRole } = render(App);
    await userEvent.click(await findByRole("button", { name: "Change folder" }));
    expect(await findByRole("button", { name: "Tue 10" })).toHaveClass("open");

    days = ["2025-01-02"];
    await userEvent.click(getByRole("button", { name: "Change folder" }));

    expect(await findByRole("button", { name: "Thu 02" })).toHaveClass("open");
    expect(queryByRole("button", { name: "Tue 10" })).not.toBeInTheDocument();
    expect(getByRole("heading", { level: 1 })).toHaveTextContent(friendly("2025-01-02"));
  });

  it("opens a future note instead of clamping to today", async () => {
    withFolder();
    journalMock.pickFolder.mockResolvedValue("/tmp/new");
    journalMock.listDays.mockResolvedValue([todayYmd(), "2099-12-25"]);

    const { findByRole, getByRole } = render(App);
    await userEvent.click(await findByRole("button", { name: "Change folder" }));

    await waitFor(() => {
      expect(journalMock.readDay).toHaveBeenLastCalledWith("2099-12-25");
    });
    expect(getByRole("heading", { level: 1 })).toHaveTextContent(friendly("2099-12-25"));
  });

  it("shows the new folder's tree after a pick", async () => {
    withFolder();
    journalMock.listDays.mockResolvedValueOnce([]);
    journalMock.listDays.mockResolvedValue(["2026-11-10"]);
    journalMock.pickFolder.mockResolvedValue("/tmp/new");

    const { findByRole, getByRole, queryByRole } = render(App);
    await findByRole("heading", { level: 1 });
    expect(queryByRole("button", { name: "Tue 10" })).not.toBeInTheDocument();

    await userEvent.click(getByRole("button", { name: "Change folder" }));

    expect(await findByRole("button", { name: "Tue 10" })).toBeInTheDocument();
  });

  it("keeps the open day when the folder picker is cancelled", async () => {
    withFolder();
    journalMock.pickFolder.mockResolvedValue(null);

    const { findByRole, getByRole } = render(App);
    await findByRole("heading", { level: 1 });
    await userEvent.click(getByRole("button", { name: "Change folder" }));

    expect(getByRole("heading", { level: 1 })).toHaveTextContent(friendly(todayYmd()));
    expect(saveSettingsMock).not.toHaveBeenCalled();
  });

  it("opens today on launch, whatever the folder holds", async () => {
    withFolder();
    journalMock.listDays.mockResolvedValue(["2026-09-01", "2026-11-10"]);

    const { findByRole } = render(App);

    expect(await findByRole("heading", { level: 1 })).toHaveTextContent(
      friendly(todayYmd()),
    );
    expect(journalMock.readDay).toHaveBeenCalledWith(todayYmd());
    expect(journalMock.readDay).not.toHaveBeenCalledWith("2026-11-10");
  });
});
