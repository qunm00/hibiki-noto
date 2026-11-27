/**
 * The ICU segmenter, built once. `null` means the runtime has none, which is
 * a WebView older than WebKit 14.1.
 */
let segmenter: Intl.Segmenter | null | undefined;

/** Returns the segmenter, or `null` where the runtime cannot build one. */
function wordSegmenter(): Intl.Segmenter | null {
  if (segmenter === undefined) {
    try {
      segmenter = new Intl.Segmenter(undefined, { granularity: "word" });
    } catch {
      segmenter = null;
    }
  }
  return segmenter;
}

/** Counts the word-like segments of a text. Punctuation and space do not count. */
export function countWords(text: string): number {
  const splitter = wordSegmenter();
  if (splitter === null) {
    // Without ICU, count by space. The number is worse for Japanese, but a
    // count is worth less than the window it sits in.
    return text.split(/\s+/).filter((word) => word !== "").length;
  }

  let count = 0;
  for (const segment of splitter.segment(text)) {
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
