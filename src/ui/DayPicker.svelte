<script lang="ts">
  import { todayYmd } from "../domain/dateTime";
  import type { Journal } from "../services/journal";

  let {
    journal,
    onOpen,
  }: {
    journal: Journal;
    onOpen: (date: string) => void;
  } = $props();

  let days = $state<string[]>([]);

  $effect(() => {
    let cancelled = false;
    void journal.listDays().then((listed) => {
      if (cancelled) {
        return;
      }
      days = [...new Set([todayYmd(), ...listed])].sort();
    });
    return () => {
      cancelled = true;
    };
  });
</script>

<div class="day-picker">
  {#each days as day (day)}
    <button type="button" onclick={() => onOpen(day)}>{day}</button>
  {/each}
</div>

<style>
  .day-picker {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
</style>
