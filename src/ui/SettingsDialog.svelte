<script lang="ts">
  import { getVersion } from "@tauri-apps/api/app";
  import { onDestroy, onMount } from "svelte";
  import {
    DEFAULT_DEBOUNCE_MS,
    DEFAULT_IDLE_MS,
    MAX_DEBOUNCE_SECONDS,
    MAX_IDLE_MINUTES,
    MIN_DEBOUNCE_SECONDS,
    MIN_IDLE_MINUTES,
    minutesToMs,
    msToMinutes,
    msToSeconds,
    normalizeSettings,
    secondsToMs,
  } from "../domain/settingsValues";
  import { type UpdateState, updateStatusLine } from "../domain/updateStatus";
  import type { AppSettings } from "../services/settings";
  import { checkForUpdate, restartApp } from "../services/update";

  let {
    settings,
    recenterKey,
    onSave,
    onClose,
  }: {
    settings: AppSettings;
    recenterKey: number;
    onSave: (next: AppSettings) => void | Promise<void>;
    onClose: () => void;
  } = $props();

  let offsetX = $state(0);
  let offsetY = $state(0);
  let dragging = $state(false);
  // Both fields are refreshed from the props by the effect below, on mount and
  // after every save the parent applies.
  let debounceSeconds = $state(0);
  let idleMinutes = $state(0);

  let originX = 0;
  let originY = 0;
  let baseX = 0;
  let baseY = 0;
  let seenRecenterKey: number | undefined;

  const folder = $derived(settings.journalDir ?? "No folder chosen");

  let version = $state("");
  let updateState = $state<UpdateState>({ phase: "idle" });
  const status = $derived(updateStatusLine(updateState));

  // A check that installs something restarts the app. The status line is set
  // before the restart is asked for, so it is on screen whenever the restart
  // takes more than a frame, and the restarted app is its own confirmation
  // when it does not.
  async function pressCheckForUpdate(): Promise<void> {
    if (updateState.phase === "checking") {
      return;
    }
    updateState = { phase: "checking" };
    try {
      const installed = await checkForUpdate();
      if (installed === null) {
        updateState = { phase: "current" };
        return;
      }
      updateState = { phase: "installed", version: installed };
      await restartApp();
    } catch (reason) {
      updateState = { phase: "failed", reason: String(reason) };
    }
  }

  // The dialog never remembers a position, and the gear recenters it.
  $effect(() => {
    if (seenRecenterKey !== undefined && recenterKey !== seenRecenterKey) {
      offsetX = 0;
      offsetY = 0;
    }
    seenRecenterKey = recenterKey;
  });

  // A save from the parent, or a folder change, refreshes the two fields.
  $effect(() => {
    debounceSeconds = msToSeconds(settings.debounceMs);
    idleMinutes = msToMinutes(settings.idleMs);
  });

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      onClose();
    }
  }

  onMount(() => {
    // The dialog must still render where there is no Tauri, as in the jsdom
    // tests: a failed version read leaves the placeholder dot.
    void getVersion()
      .then((value) => (version = value))
      .catch(() => {});
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  async function save(next: AppSettings): Promise<void> {
    const normalized = normalizeSettings(next);
    debounceSeconds = msToSeconds(normalized.debounceMs);
    idleMinutes = msToMinutes(normalized.idleMs);
    await onSave(normalized);
  }

  function changeDebounce(): void {
    void save({ ...settings, debounceMs: secondsToMs(debounceSeconds) });
  }

  function changeIdle(): void {
    void save({ ...settings, idleMs: minutesToMs(idleMinutes) });
  }

  function restoreDefaults(): void {
    void save({ ...settings, debounceMs: DEFAULT_DEBOUNCE_MS, idleMs: DEFAULT_IDLE_MS });
  }

  function stopDrag(): void {
    dragging = false;
    window.removeEventListener("pointermove", moveDrag);
    window.removeEventListener("pointerup", stopDrag);
  }

  function moveDrag(event: MouseEvent): void {
    offsetX = baseX + (event.clientX - originX);
    offsetY = baseY + (event.clientY - originY);
  }

  function startDrag(event: MouseEvent): void {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    dragging = true;
    originX = event.clientX;
    originY = event.clientY;
    baseX = offsetX;
    baseY = offsetY;
    window.addEventListener("pointermove", moveDrag);
    window.addEventListener("pointerup", stopDrag);
  }

  onDestroy(stopDrag);

  /** Attaches the drag listener to the title bar as a node, not an attribute. */
  function dragHandle(node: HTMLElement): { destroy: () => void } {
    node.addEventListener("pointerdown", startDrag);
    return {
      destroy: () => node.removeEventListener("pointerdown", startDrag),
    };
  }
</script>

<div
  class="dialog"
  role="dialog"
  aria-labelledby="settings-title"
  style="--drag-x: {offsetX}px; --drag-y: {offsetY}px"
>
  <div class="titlebar" class:dragging use:dragHandle>
    <h2 id="settings-title">Settings</h2>
    <button type="button" class="close" aria-label="Close settings" onclick={onClose}>
      &times;
    </button>
  </div>

  <div class="field">
    <span class="label">Journal folder</span>
    <p class="path" title={folder}>{folder}</p>
  </div>

  <div class="field">
    <label for="debounce">Debounced autosave</label>
    <div class="row">
      <input
        id="debounce"
        type="number"
        min={MIN_DEBOUNCE_SECONDS}
        max={MAX_DEBOUNCE_SECONDS}
        step="1"
        bind:value={debounceSeconds}
        onchange={changeDebounce}
      >
      <span class="unit">seconds</span>
    </div>
  </div>

  <div class="field">
    <label for="idle">New block after a pause</label>
    <div class="row">
      <input
        id="idle"
        type="number"
        min={MIN_IDLE_MINUTES}
        max={MAX_IDLE_MINUTES}
        step="1"
        bind:value={idleMinutes}
        onchange={changeIdle}
      >
      <span class="unit">minutes</span>
    </div>
  </div>

  <div class="field">
    <span class="label">Version</span>
    <div class="row">
      <p class="version">{version === "" ? "…" : `Version ${version}`}</p>
      <button
        type="button"
        class="update"
        disabled={updateState.phase === "checking"}
        onclick={pressCheckForUpdate}
      >
        Check for updates
      </button>
    </div>
    {#if status !== ""}
      <p class="status" role="status">{status}</p>
    {/if}
  </div>

  <button type="button" class="restore" onclick={restoreDefaults}>
    Restore defaults
  </button>
</div>

<style>
  .dialog {
    position: fixed;
    left: 50%;
    top: 50%;
    z-index: 10;
    width: 22rem;
    max-width: calc(100vw - 2rem);
    transform: translate(-50%, -50%) translate(var(--drag-x, 0px), var(--drag-y, 0px));
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding: 1rem;
    background: #fff;
    border: 1px solid #ddd;
    border-radius: 0.5rem;
    box-shadow: 0 10px 30px rgb(0 0 0 / 15%);
    font-size: 0.9rem;
  }

  .titlebar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    cursor: grab;
    user-select: none;
  }

  .titlebar.dragging {
    cursor: grabbing;
  }

  h2 {
    margin: 0;
    font-size: 1rem;
  }

  .close {
    border: none;
    background: none;
    cursor: pointer;
    font-size: 1.25rem;
    line-height: 1;
    padding: 0.25rem 0.5rem;
    border-radius: 0.25rem;
  }

  .close:hover {
    background: #f0f0f0;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .label {
    font-weight: 600;
  }

  .path {
    margin: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: #555;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  input {
    width: 5rem;
    padding: 0.25rem 0.5rem;
    border: 1px solid #ccc;
    border-radius: 0.25rem;
  }

  .unit {
    color: #666;
  }

  .version {
    margin: 0;
    color: #555;
  }

  .update {
    margin-left: auto;
    padding: 0.25rem 0.5rem;
    border: 1px solid #ccc;
    border-radius: 0.25rem;
    background: none;
    cursor: pointer;
  }

  .update:hover:enabled {
    background: #f0f0f0;
  }

  .update:disabled {
    color: #999;
    cursor: default;
  }

  .status {
    margin: 0;
    color: #555;
    font-size: 0.85rem;
  }

  .restore {
    align-self: flex-start;
    padding: 0.25rem 0.5rem;
    border: 1px solid #ccc;
    border-radius: 0.25rem;
    background: none;
    cursor: pointer;
  }

  .restore:hover {
    background: #f0f0f0;
  }

  button {
    font: inherit;
  }
</style>
