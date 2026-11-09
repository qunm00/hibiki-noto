<script lang="ts">
  import { onMount } from "svelte";
  import { formatDateLong, todayYmd } from "./domain/dateTime";
  import EditorHost from "./editor/EditorHost.svelte";
  import { createJournal } from "./services/journal";
  import { type AppSettings, loadSettings, saveSettings } from "./services/settings";
  import SettingsPane from "./ui/SettingsPane.svelte";
  import Sidebar from "./ui/Sidebar.svelte";

  const journal = createJournal();
  let settings = $state<AppSettings | null>(null);
  let content = $state("");
  let date = $state(todayYmd());
  let showSettings = $state(false);

  onMount(async () => {
    const loaded = await loadSettings();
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
        <Sidebar {journal} openDate={date} onOpen={openDay} />
      </aside>

      <div class="editor">
        <header>
          <h1>{formatDateLong(date)}</h1>
          <div class="toolbar">
            <button type="button" onclick={() => (showSettings = !showSettings)}>
              Settings
            </button>
          </div>
        </header>

        {#if showSettings}
          <SettingsPane {settings} onChangeFolder={chooseFolder} />
        {/if}

        <EditorHost
          {content}
          {journal}
          {date}
          debounceMs={settings.debounceMs}
          idleMs={settings.idleMs}
        />
      </div>
    </div>
  {/if}
</main>

<style>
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
    overflow-y: auto;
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

  .toolbar {
    display: flex;
    gap: 0.5rem;
  }

  .first-launch {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    align-items: flex-start;
  }
</style>
