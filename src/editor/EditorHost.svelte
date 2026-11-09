<script lang="ts">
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

  $effect(() => {
    const element = editorEl;
    if (!element) {
      return;
    }

    const editor = createEditor({ element, content });
    const session = createBlockSession({ editor, journal, date, debounceMs, idleMs });
    const update = () => {
      isEmpty = editor.isEmpty;
    };
    editor.on("update", update);
    update();

    return () => {
      session.dispose();
      editor.destroy();
    };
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
