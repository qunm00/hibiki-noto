import { describe, expect, it } from "vitest";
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
