<script lang="ts">
  import { onMount } from "svelte";
  import { formatDateLong, todayYmd } from "./domain/dateTime";
  import EditorHost from "./editor/EditorHost.svelte";
  import { createJournal } from "./services/journal";
  import { type AppSettings, loadSettings, saveSettings } from "./services/settings";
  import DayPicker from "./ui/DayPicker.svelte";
  import SettingsPane from "./ui/SettingsPane.svelte";

  const journal = createJournal();
  let settings = $state<AppSettings | null>(null);
  let content = $state("");
  let date = $state(todayYmd());
  let showSettings = $state(false);
  let showDays = $state(false);

  onMount(async () => {
    const loaded = await loadSettings();
    settings = loaded;
    if (loaded.journalDir !== null) {
      content = await journal.readDay(date);
    }
  });

  async function chooseFolder(): Promise<void> {
    const dir = await journal.pickFolder();
    if (dir !== null && settings !== null) {
      const next: AppSettings = { ...settings, journalDir: dir };
      await saveSettings(next);
      settings = next;
      content = await journal.readDay(date);
    }
  }

  async function openDay(next: string): Promise<void> {
    const nextContent = await journal.readDay(next);
    date = next;
    content = nextContent;
    showDays = false;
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
    <header>
      <h1>{formatDateLong(date)}</h1>
      <div class="toolbar">
        <button type="button" onclick={() => (showDays = !showDays)}>Open day</button>
        <button type="button" onclick={() => (showSettings = !showSettings)}>
          Settings
        </button>
      </div>
    </header>

    {#if showSettings}
      <SettingsPane {settings} onChangeFolder={chooseFolder} />
    {/if}

    {#if showDays}
      <DayPicker {journal} onOpen={openDay} />
    {/if}

    <EditorHost
      {content}
      {journal}
      {date}
      debounceMs={settings.debounceMs}
      idleMs={settings.idleMs}
    />
  {/if}
</main>

<style>
  main {
    max-width: 48rem;
    margin: 0 auto;
    padding: 2rem 1rem;
    font-family: system-ui, sans-serif;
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
