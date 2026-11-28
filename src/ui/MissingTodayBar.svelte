<script lang="ts">
  import { formatDateLong } from "../domain/dateTime";

  let {
    today,
    onCreate,
    onDismiss,
  }: {
    today: string;
    onCreate: () => void;
    onDismiss: () => void;
  } = $props();
</script>

<div class="bar" role="status">
  <p>There is no note for {formatDateLong(today)}.</p>
  <button type="button" class="create" onclick={onCreate}>Create today's note</button>
  <button type="button" class="dismiss" aria-label="Dismiss" onclick={onDismiss}>
    &times;
  </button>
</div>

<style>
  .bar {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem 1rem;
    background: #fff7ed;
    border-bottom: 1px solid #fed7aa;
  }

  .bar p {
    margin: 0;
    flex: 1;
    font-size: 0.9rem;
    color: #475569;
  }

  .create {
    padding: 0.25rem 0.5rem;
    border: 1px solid #cbd5e1;
    border-radius: 0.25rem;
    background: #fff;
    cursor: pointer;
  }

  .dismiss {
    border: none;
    background: none;
    cursor: pointer;
    font-size: 1.1rem;
    line-height: 1;
    padding: 0.25rem 0.5rem;
  }

  button {
    font: inherit;
  }
</style>
