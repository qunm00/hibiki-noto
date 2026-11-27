<script lang="ts">
  import { onMount } from "svelte";
  import { formatDateLong, todayYmd } from "./domain/dateTime";
  import { normalizeSettings } from "./domain/settingsValues";
  import { formatWordCount } from "./domain/wordCount";
  import EditorHost from "./editor/EditorHost.svelte";
  import { createJournal } from "./services/journal";
  import { type AppSettings, loadSettings, saveSettings } from "./services/settings";
  import SettingsDialog from "./ui/SettingsDialog.svelte";
  import Sidebar from "./ui/Sidebar.svelte";

  const journal = createJournal();
  let settings = $state<AppSettings | null>(null);
  let content = $state("");
  let date = $state(todayYmd());
  let settingsOpen = $state(false);
  let recenterKey = $state(0);
  let wordCount = $state(0);

  onMount(async () => {
    // The settings file can hold values the current UI cannot produce, such as
    // a zero timer written by the old pane. Normalize on load so the block
    // timers never see them, and write the corrected values on the next save.
    const loaded = normalizeSettings(await loadSettings());
    settings = loaded;
    if (loaded.journalDir !== null) {
      await journal.normalizeLayout();
      content = await journal.readDay(date);
    }
  });

  async function chooseFolder(): Promise<void> {
    const dir = await journal.pickFolder();
    if (dir !== null && settings !== null) {
      const next: AppSettings = { ...settings, journalDir: dir };
      await saveSettings(next);
      settings = next;
      await journal.normalizeLayout();
      content = await journal.readDay(date);
    }
  }

  async function openDay(next: string): Promise<void> {
    const nextContent = await journal.readDay(next);
    date = next;
    content = nextContent;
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
        <Sidebar
          {journal}
          openDate={date}
          onOpen={openDay}
          onOpenSettings={openSettings}
        />
      </aside>

      <div class="editor">
        <header>
          <h1>{formatDateLong(date)}</h1>
        </header>

        {#if settingsOpen}
          <SettingsDialog
            {settings}
            {recenterKey}
            onSave={applySettings}
            onChangeFolder={chooseFolder}
            onClose={() => (settingsOpen = false)}
          />
        {/if}

        <EditorHost
          {content}
          {journal}
          {date}
          debounceMs={settings.debounceMs}
          idleMs={settings.idleMs}
          onWordCount={handleWordCount}
        />
      </div>
    </div>

    <footer class="status-bar">
      <span>{formatWordCount(wordCount)}</span>
    </footer>
  {/if}
</main>

<style>
  main {
    height: 100vh;
    font-family: system-ui, sans-serif;
    display: flex;
    flex-direction: column;
  }

  .layout {
    display: flex;
    flex: 1;
    min-height: 0;
  }

  .sidebar {
    width: 16rem;
    flex-shrink: 0;
    border-right: 1px solid #ddd;
    padding: 1rem;
    overflow: hidden;
  }

  .editor {
    flex: 1;
    padding: 2rem 1rem;
    overflow-y: auto;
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
    justify-content: flex-end;
    align-items: center;
    padding: 0.25rem 1rem;
    border-top: 1px solid #ddd;
    color: #475569;
    font-size: 0.8rem;
    font-variant-numeric: tabular-nums;
  }
</style>
