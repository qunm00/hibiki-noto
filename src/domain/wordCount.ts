/** Splits text into words the way ICU does, so scripts without spaces work. */
const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });

/** Counts the word-like segments of a text. Punctuation and space do not count. */
export function countWords(text: string): number {
  let count = 0;
  for (const segment of segmenter.segment(text)) {
    if (segment.isWordLike) {
      count += 1;
    }
  }
  return count;
}

/** Formats a count for the status bar, with a locale-free thousands separator. */
export function formatWordCount(count: number): string {
  const digits = String(count).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return count === 1 ? "1 word" : `${digits} words`;
}
