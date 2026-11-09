<script lang="ts">
  import { type AppSettings, saveSettings } from "../services/settings";

  let {
    settings,
    onChangeFolder,
  }: {
    settings: AppSettings;
    onChangeFolder: () => void;
  } = $props();

  let debounce = $state(0);
  let idle = $state(0);

  $effect(() => {
    debounce = settings.debounceMs;
    idle = settings.idleMs;
  });

  async function save(): Promise<void> {
    await saveSettings({ ...settings, debounceMs: debounce, idleMs: idle });
  }
</script>

<div class="settings-pane">
  <label>
    Debounce (ms)
    <input type="number" bind:value={debounce} onchange={save}>
  </label>
  <label>
    Idle (ms)
    <input type="number" bind:value={idle} onchange={save}>
  </label>
  <button type="button" onclick={onChangeFolder}>Change folder</button>
</div>

<style>
  .settings-pane {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    align-items: flex-start;
  }

  label {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }
</style>
