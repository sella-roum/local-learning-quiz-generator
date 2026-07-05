import { describe, it, expect } from "vitest";
import {
  normalizeCategoryName,
  validateCategoryName,
  buildCategorySummaries,
  UNCATEGORIZED_LABEL,
} from "@/lib/category-management";
import type { Quiz } from "@/lib/db";

function makeQuiz(overrides: Partial<Quiz> = {}): Quiz {
  return {
    id: 1,
    category: "一般",
    question: "Q?",
    options: ["A", "B", "C", "D"],
    correctOptionIndex: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe("normalizeCategoryName", () => {
  it("trims whitespace", () => {
    expect(normalizeCategoryName("  science  ")).toBe("science");
  });

  it("collapses multiple spaces", () => {
    expect(normalizeCategoryName("computer  science")).toBe("computer science");
  });

  it("returns empty string for whitespace-only input", () => {
    expect(normalizeCategoryName("   ")).toBe("");
  });
});

describe("validateCategoryName", () => {
  it("rejects empty name", () => {
    const result = validateCategoryName("");
    expect(result.valid).toBe(false);
    expect(result.message).toContain("空");
  });

  it("rejects name longer than 60 characters", () => {
    const result = validateCategoryName("a".repeat(61));
    expect(result.valid).toBe(false);
    expect(result.message).toContain("60文字");
  });

  it("accepts name of exactly 60 characters", () => {
    const result = validateCategoryName("a".repeat(60));
    expect(result.valid).toBe(true);
  });

  it("rejects name with forward slash", () => {
    const result = validateCategoryName("a/b");
    expect(result.valid).toBe(false);
  });

  it("rejects name with backslash", () => {
    const result = validateCategoryName("a\\b");
    expect(result.valid).toBe(false);
  });

  it("rejects name with newline", () => {
    const result = validateCategoryName("a\nb");
    expect(result.valid).toBe(false);
  });

  it("rejects reserved name 未分類", () => {
    const result = validateCategoryName("未分類");
    expect(result.valid).toBe(false);
    expect(result.message).toContain("予約語");
  });
});

describe("buildCategorySummaries", () => {
  it("treats empty category as uncategorized", () => {
    const quizzes = [
      makeQuiz({ category: "" }),
      makeQuiz({ category: "  " }),
    ];
    const summaries = buildCategorySummaries(quizzes);
    const uncategorized = summaries.find((s) => s.isUncategorized);
    expect(uncategorized).toBeDefined();
    expect(uncategorized!.quizCount).toBe(2);
  });

  it("returns quiz counts for regular categories", () => {
    const quizzes = [
      makeQuiz({ category: "Science" }),
      makeQuiz({ category: "Science" }),
      makeQuiz({ category: "Math" }),
    ];
    const summaries = buildCategorySummaries(quizzes);
    const science = summaries.find((s) => s.name === "Science");
    const math = summaries.find((s) => s.name === "Math");
    expect(science?.quizCount).toBe(2);
    expect(math?.quizCount).toBe(1);
  });

  it("places uncategorized last", () => {
    const quizzes = [
      makeQuiz({ category: "" }),
      makeQuiz({ category: "Math" }),
    ];
    const summaries = buildCategorySummaries(quizzes);
    const last = summaries[summaries.length - 1];
    expect(last.isUncategorized).toBe(true);
  });

  it("sorts regular categories alphabetically", () => {
    const quizzes = [
      makeQuiz({ category: "Zoo" }),
      makeQuiz({ category: "Apple" }),
      makeQuiz({ category: "Banana" }),
    ];
    const summaries = buildCategorySummaries(quizzes);
    expect(summaries[0].name).toBe("Apple");
    expect(summaries[1].name).toBe("Banana");
    expect(summaries[2].name).toBe("Zoo");
  });

  it("returns empty array for empty input", () => {
    expect(buildCategorySummaries([])).toEqual([]);
  });
});
