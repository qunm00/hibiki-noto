<script lang="ts">
  import { todayYmd } from "../domain/dateTime";
  import { groupNotes, type NoteYear, sidebarRows } from "../domain/noteTree";
  import type { Journal } from "../services/journal";

  let {
    journal,
    openDate,
    onOpen,
    onOpenSettings,
    onChangeFolder,
  }: {
    journal: Journal;
    openDate: string;
    onOpen: (date: string) => void;
    onOpenSettings: () => void;
    onChangeFolder: () => void;
  } = $props();

  let tree = $state<NoteYear[]>([]);
  let expanded = $state<Set<string>>(new Set());
  // One line per visible node, in display order. Flattening here is what keeps
  // the rows apart: nesting them let the day buttons run along one line.
  let rows = $derived(sidebarRows(tree, expanded));

  $effect(() => {
    let cancelled = false;
    void journal.listDays().then((listed) => {
      if (cancelled) {
        return;
      }
      tree = groupNotes(listed);
      // The year and month holding the open day start expanded; the rest collapsed.
      expanded = new Set([openDate.slice(0, 4), openDate.slice(0, 7)]);
    });
    return () => {
      cancelled = true;
    };
  });

  function toggle(key: string): void {
    const next = new Set(expanded);
    if (next.has(key)) {
      next.delete(key);
    } else {
      next.add(key);
    }
    expanded = next;
  }
</script>

<div class="sidebar">
  <div class="tree">
    <button type="button" class="row today" onclick={() => onOpen(todayYmd())}>
      Today
    </button>

    {#each rows as row (row.key)}
      {#if row.kind === "day"}
        <button
          type="button"
          class="row day"
          class:open={row.ymd === openDate}
          style:padding-left={`${0.5 + row.depth * 0.75}rem`}
          onclick={() => onOpen(row.ymd)}
        >
          <span class="bullet" aria-hidden="true"></span>
          {row.label}
        </button>
      {:else}
        <button
          type="button"
          class="row group"
          aria-expanded={expanded.has(row.key)}
          style:padding-left={`${0.5 + row.depth * 0.75}rem`}
          onclick={() => toggle(row.key)}
        >
          <svg
            class="chevron"
            class:closed={!expanded.has(row.key)}
            viewBox="0 0 16 16"
            width="12"
            height="12"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M5 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" />
          </svg>
          {row.label}
        </button>
      {/if}
    {/each}
  </div>

  <div class="footer">
    <button
      type="button"
      class="folder"
      aria-label="Change folder"
      title="Change folder"
      onclick={onChangeFolder}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"
        />
      </svg>
    </button>

    <button
      type="button"
      class="gear"
      aria-label="Settings"
      title="Settings"
      onclick={onOpenSettings}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"
        />
        <circle cx="12" cy="12" r="3" />
      </svg>
    </button>
  </div>
</div>

<style>
  .sidebar {
    display: flex;
    flex-direction: column;
    height: 100%;
  }

  .tree {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    overflow-y: auto;
  }

  .footer {
    flex-shrink: 0;
    display: flex;
    gap: 0.25rem;
    margin-top: auto;
    padding-top: 0.5rem;
    border-top: 1px solid #eee;
  }

  .folder,
  .gear {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2rem;
    height: 2rem;
    padding: 0;
    color: #555;
  }

  .folder:hover,
  .gear:hover {
    background: #f0f0f0;
  }

  button {
    text-align: left;
    border: none;
    background: none;
    cursor: pointer;
    padding: 0.25rem 0.5rem;
    border-radius: 0.25rem;
  }

  button:hover {
    background: #f0f0f0;
  }

  button.open {
    background: #dbeafe;
  }

  /* Every row is its own full-width line, so no row can sit beside another. */
  .row {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    width: 100%;
  }

  .group {
    font-weight: 600;
  }

  .chevron {
    flex-shrink: 0;
    transform: rotate(90deg);
    transition: transform 100ms;
  }

  .chevron.closed {
    transform: rotate(0deg);
  }

  .day .bullet {
    width: 12px;
    flex-shrink: 0;
  }
</style>
