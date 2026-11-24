<script lang="ts">
  import { untrack } from "svelte";
  import type { Journal } from "../services/journal";
  import { createBlockSession } from "./blockSession";
  import { createEditor } from "./editor";

  let {
    content,
    journal,
    date,
    debounceMs,
    idleMs,
  }: {
    content: string;
    journal: Journal;
    date: string;
    debounceMs: number;
    idleMs: number;
  } = $props();

  let editorEl: HTMLElement | undefined;
  let isEmpty = $state(true);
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

    const update = () => {
      isEmpty = editor.isEmpty;
    };
    editor.on("update", update);
    update();

    return () => {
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
  {#if isEmpty}
    <p class="empty-state">Write about your day.</p>
  {/if}
</div>

<style>
  .editor-host {
    position: relative;
    padding-left: 4rem;
  }

  .editor-mount :global(.ProseMirror) {
    outline: none;
    min-height: 60vh;
  }

  .editor-mount :global(.ProseMirror [data-hibiki-block][data-time]) {
    /* The stamp below is absolutely positioned, so the block must own the
       containing block. Without this the stamp anchors to `.ProseMirror`
       (Tiptap gives it `position: relative`) and every block's stamp piles
       onto the top-left corner. */
    position: relative;
  }

  .editor-mount :global(.ProseMirror [data-hibiki-block][data-time]::before) {
    content: attr(data-time);
    position: absolute;
    right: 100%;
    margin-right: 0.75rem;
    top: 0;
    color: #94a3b8;
    font-size: 0.8em;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .empty-state {
    color: #94a3b8;
    margin: 0;
  }
</style>
