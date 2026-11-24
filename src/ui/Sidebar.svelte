<script lang="ts">
  import { todayYmd } from "../domain/dateTime";
  import { groupNotes, type NoteYear } from "../domain/noteTree";
  import type { Journal } from "../services/journal";

  let {
    journal,
    openDate,
    onOpen,
    onOpenSettings,
  }: {
    journal: Journal;
    openDate: string;
    onOpen: (date: string) => void;
    onOpenSettings: () => void;
  } = $props();

  let tree = $state<NoteYear[]>([]);
  let expanded = $state<Set<string>>(new Set());

  function monthKey(year: number, month: number): string {
    return `${year}-${String(month).padStart(2, "0")}`;
  }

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
    <button type="button" class="today" onclick={() => onOpen(todayYmd())}>Today</button>

    {#each tree as year (year.year)}
      <div class="year">
        <button
          type="button"
          class="disclosure"
          aria-expanded={expanded.has(String(year.year))}
          onclick={() => toggle(String(year.year))}
        >
          {year.year}
        </button>

        {#if expanded.has(String(year.year))}
          {#each year.months as month (month.month)}
            <div class="month">
              <button
                type="button"
                class="disclosure"
                aria-expanded={expanded.has(monthKey(year.year, month.month))}
                onclick={() => toggle(monthKey(year.year, month.month))}
              >
                {month.name}
              </button>

              {#if expanded.has(monthKey(year.year, month.month))}
                {#each month.days as day (day.ymd)}
                  <button
                    type="button"
                    class:open={day.ymd === openDate}
                    onclick={() => onOpen(day.ymd)}
                  >
                    {day.weekday} {String(day.day).padStart(2, "0")}
                  </button>
                {/each}
              {/if}
            </div>
          {/each}
        {/if}
      </div>
    {/each}
  </div>

  <div class="footer">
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
    gap: 0.25rem;
    overflow-y: auto;
  }

  .footer {
    flex-shrink: 0;
    margin-top: auto;
    padding-top: 0.5rem;
    border-top: 1px solid #eee;
  }

  .gear {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2rem;
    height: 2rem;
    padding: 0;
    color: #555;
  }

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

  .disclosure {
    font-weight: 600;
  }

  .month {
    margin-left: 1rem;
  }

  .month button:not(.disclosure) {
    margin-left: 1rem;
  }
</style>
