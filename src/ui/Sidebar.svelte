<script lang="ts">
  import { todayYmd } from "../domain/dateTime";
  import { groupNotes, type NoteYear } from "../domain/noteTree";
  import type { Journal } from "../services/journal";

  let {
    journal,
    openDate,
    onOpen,
  }: {
    journal: Journal;
    openDate: string;
    onOpen: (date: string) => void;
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

<style>
  .sidebar {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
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
