import { describe, expect, it, vi } from "vitest";
import { countWords, formatWordCount } from "./wordCount";

describe("countWords", () => {
  it("counts the words of an English sentence and skips the punctuation", () => {
    expect(countWords("Today I wrote about the beans, and then it rained.")).toBe(10);
  });

  it("counts an empty or blank text as zero words", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("   \n\t ")).toBe(0);
  });

  it("counts punctuation as no words", () => {
    expect(countWords("--- ... !!!")).toBe(0);
  });

  it("counts a Japanese sentence as several words, not one", () => {
    expect(countWords("日本語の文章です。")).toBeGreaterThan(1);
  });

  // A WebView older than WebKit 14.1 has no `Intl.Segmenter`. The count is worth
  // less than the app, so it degrades to a space split instead of failing at
  // import time and leaving an empty window.
  it("keeps counting when the runtime has no Intl.Segmenter", async () => {
    vi.resetModules();
    vi.stubGlobal("Intl", { Segmenter: undefined } as unknown as typeof Intl);

    try {
      const fresh = await import("./wordCount");
      expect(fresh.countWords("hello there")).toBe(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("formatWordCount", () => {
  it("pluralises one word", () => {
    expect(formatWordCount(1)).toBe("1 word");
  });

  it("keeps the plural for zero and many", () => {
    expect(formatWordCount(0)).toBe("0 words");
    expect(formatWordCount(2)).toBe("2 words");
  });

  it("groups thousands without the machine locale", () => {
    expect(formatWordCount(1234)).toBe("1,234 words");
    expect(formatWordCount(1234567)).toBe("1,234,567 words");
  });
});
