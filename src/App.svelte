<script lang="ts">
  import { onMount } from "svelte";
  import { formatDateLong, latestDay, todayYmd } from "./domain/dateTime";
  import { normalizeSettings } from "./domain/settingsValues";
  import { formatWordCount } from "./domain/wordCount";
  import EditorHost from "./editor/EditorHost.svelte";
  import { createJournal } from "./services/journal";
  import { type AppSettings, loadSettings, saveSettings } from "./services/settings";
  import MissingTodayBar from "./ui/MissingTodayBar.svelte";
  import SettingsDialog from "./ui/SettingsDialog.svelte";
  import Sidebar from "./ui/Sidebar.svelte";

  const journal = createJournal();
  let settings = $state<AppSettings | null>(null);
  let content = $state("");
  let date = $state(todayYmd());
  // A pick changes the folder, so the sidebar has to build its tree again. The
  // counter keys the sidebar, and a new key remounts it with the new folder.
  let folderVersion = $state(0);
  let settingsOpen = $state(false);
  let recenterKey = $state(0);
  let wordCount = $state(0);
  // True while today's file is in the journal. The bar reads it.
  let todayExists = $state(true);
  // A dismiss lasts for this session only, so it is not saved.
  let dismissed = $state(false);

  onMount(async () => {
    // The settings file can hold values the current UI cannot produce, such as
    // a zero timer written by the old pane. Normalize on load so the block
    // timers never see them, and write the corrected values on the next save.
    const loaded = normalizeSettings(await loadSettings());
    if (loaded.journalDir !== null) {
      await journal.normalizeLayout();
      // Open the day before the panes mount, so the sidebar reads a day list
      // that already holds today's new file and never has to list twice.
      await openDay(date);
    }
    settings = loaded;
  });

  async function chooseFolder(): Promise<void> {
    const dir = await journal.pickFolder();
    if (dir !== null && settings !== null) {
      const next: AppSettings = { ...settings, journalDir: dir };
      await saveSettings(next);
      settings = next;
      await journal.normalizeLayout();
      // Open the newest note rather than today's empty page, so a folder full of
      // notes renders as itself the moment it is picked.
      await openDay(latestDay(await journal.listDays()) ?? todayYmd());
      folderVersion += 1;
    }
  }

  async function openDay(next: string): Promise<void> {
    if (next === todayYmd()) {
      const created = await journal.ensureDay(next);
      if (created) {
        // A new row appeared, so the sidebar has to build its tree again.
        folderVersion += 1;
      }
      // The create either wrote the file or found it, so today exists now.
      todayExists = true;
    } else {
      todayExists = (await journal.listDays()).includes(todayYmd());
    }
    const nextContent = await journal.readDay(next);
    date = next;
    content = nextContent;
  }

  /** Creates today's note from the bar, and keeps the page when that fails. */
  async function createToday(): Promise<void> {
    try {
      await openDay(todayYmd());
    } catch {
      // A failed create leaves the page and the bar as they were. The app has
      // no error surface today, and this failure reads like a failed save.
    }
  }

  /** Opens the settings, or brings an open dialog back to the center. */
  function openSettings(): void {
    recenterKey += 1;
    settingsOpen = true;
  }

  /**
   * Saves the settings and updates the copy the editor reads, so a new timing
   * applies to the next keystroke instead of the next launch.
   */
  async function applySettings(next: AppSettings): Promise<void> {
    await saveSettings(next);
    settings = next;
  }

  /** Records the count the editor reports, so the bar can render it. */
  function handleWordCount(count: number): void {
    wordCount = count;
  }
</script>

<main>
  {#if settings === null}
    <p>Loading…</p>
  {:else if settings.journalDir === null}
    <section class="first-launch">
      <p>Choose a folder for your journal.</p>
      <button type="button" onclick={chooseFolder}>Choose folder</button>
    </section>
  {:else}
    <div class="layout">
      <aside class="sidebar">
        {#key folderVersion}
          <Sidebar
            {journal}
            openDate={date}
            onOpen={openDay}
            onOpenSettings={openSettings}
            onChangeFolder={chooseFolder}
          />
        {/key}
      </aside>

      <div class="editor">
        {#if settingsOpen}
          <SettingsDialog
            {settings}
            {recenterKey}
            onSave={applySettings}
            onClose={() => (settingsOpen = false)}
          />
        {/if}

        {#if !dismissed && !todayExists && date !== todayYmd()}
          <MissingTodayBar
            today={todayYmd()}
            onCreate={createToday}
            onDismiss={() => (dismissed = true)}
          />
        {/if}

        <div class="editor-scroll">
          <header>
            <h1>{formatDateLong(date)}</h1>
          </header>

          <EditorHost
            {content}
            {journal}
            {date}
            debounceMs={settings.debounceMs}
            idleMs={settings.idleMs}
            onWordCount={handleWordCount}
          />
        </div>

        <footer class="status-bar">
          <!-- The stamp has no button, so the bar is where a writer finds it. -->
          <span class="stamp-hint"> <span>Ctrl/⌘+Shift+T</span> stamp a time </span>
          <span>{formatWordCount(wordCount)}</span>
        </footer>
      </div>
    </div>
  {/if}
</main>

<style>
  /* The browser gives `body` an 8px margin, which pushes a `height: 100vh`
     page past the bottom of the window and clips the status bar. The panes
     own their scrolling, so the page never scrolls. */
  :global(body) {
    margin: 0;
    overflow: hidden;
  }

  main {
    height: 100vh;
    font-family: system-ui, sans-serif;
  }

  .layout {
    display: flex;
    height: 100%;
  }

  .sidebar {
    width: 16rem;
    flex-shrink: 0;
    border-right: 1px solid #ddd;
    padding: 1rem;
    overflow: hidden;
  }

  /* The editor column holds the writing area, which scrolls, and the status
     bar, which does not. The bar spans this column only, so it never sits
     under the sidebar. */
  .editor {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  .editor-scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 2rem 1rem;
  }

  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 1rem;
  }

  .first-launch {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    align-items: flex-start;
  }

  .status-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.25rem 1rem;
    border-top: 1px solid #ddd;
    color: #475569;
    font-size: 0.8rem;
    font-variant-numeric: tabular-nums;
  }

  .stamp-hint {
    color: #94a3b8;
  }
</style>
