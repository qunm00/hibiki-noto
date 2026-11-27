<script lang="ts">
  import { untrack } from "svelte";
  import type { Journal } from "../services/journal";
  import { createBlockSession } from "./blockSession";
  import { createEditor, reportWordCount } from "./editor";

  let {
    content,
    journal,
    date,
    debounceMs,
    idleMs,
    onWordCount = () => {},
  }: {
    content: string;
    journal: Journal;
    date: string;
    debounceMs: number;
    idleMs: number;
    onWordCount?: (count: number) => void;
  } = $props();

  let editorEl: HTMLElement | undefined;
  let session: ReturnType<typeof createBlockSession> | null = null;

  $effect(() => {
    const element = editorEl;
    if (!element) {
      return;
    }

    const editor = createEditor({ element, content });
    // Read the timings without making them a dependency of this effect. A new
    // timing must not tear down the editor, because the day's text lives in
    // the editor and the pending save lives in the session. The effect below
    // pushes new timings into the live session instead.
    const timings = untrack(() => ({ debounceMs, idleMs }));
    const activeSession = createBlockSession({
      editor,
      journal,
      date,
      ...timings,
    });
    session = activeSession;

    // The app passes a named function, so capturing it once is safe, and a
    // fresh parent render must not tear the editor down.
    const stopReporting = reportWordCount(
      editor,
      untrack(() => onWordCount),
    );

    return () => {
      stopReporting();
      activeSession.dispose();
      session = null;
      editor.destroy();
    };
  });

  // Attach the timings to the session that this component already built. On
  // mount the construction effect above runs first, so the session exists.
  $effect(() => {
    session?.setTimings({ debounceMs, idleMs });
  });
</script>

<div class="editor-host">
  <div class="editor-mount" bind:this={editorEl}></div>
</div>

<style>
  .editor-mount :global(.ProseMirror) {
    outline: none;
    min-height: 60vh;
  }

  .editor-mount :global(.ProseMirror [data-hibiki-block][data-time]) {
    /* The pill is absolutely positioned on the divide, so the block must own
       the containing block. The border is the divide, and it also stops the
       first child's top margin from collapsing out of the block, so the text
       keeps clear of the pill. */
    position: relative;
    border-top: 1px solid #ddd;
    margin-top: 1.5rem;
    padding-top: 0.5rem;
  }

  .editor-mount :global(.ProseMirror [data-hibiki-block][data-time]::before) {
    content: attr(data-time);
    position: absolute;
    left: 0;
    top: 0;
    transform: translateY(-50%);
    padding: 0.1rem 0.5rem;
    border-radius: 999px;
    background: #eef2f7;
    color: #475569;
    font-size: 0.8em;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  /* The Placeholder extension stamps `data-placeholder` on the empty
     textblock, plus `is-editor-empty` while the whole day is blank. Its docs
     recipe: float with zero height, so the text stays on the caret's line
     instead of pushing that line down. */
  .editor-mount :global(.ProseMirror p.is-editor-empty:first-child::before) {
    content: attr(data-placeholder);
    float: left;
    height: 0;
    color: #94a3b8;
    pointer-events: none;
  }
</style>
