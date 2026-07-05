import { describe, it, expect, beforeEach, afterAll } from "vitest";
import {
  normalizeCategoryName,
  validateCategoryName,
  buildCategorySummaries,
  renameCategory,
  mergeCategories,
  assignUncategorizedQuizzes,
  UNCATEGORIZED_LABEL,
} from "@/lib/category-management";
import { db, type Quiz } from "@/lib/db";

function makeQuiz(overrides: Partial<Quiz> = {}): Quiz {
  return {
    category: "一般",
    question: "Q?",
    options: ["A", "B", "C", "D"],
    correctOptionIndex: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as Quiz;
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

describe("renameCategory", () => {
  beforeEach(async () => {
    await db.quizzes.clear();
    await db.quizzes.bulkAdd([
      makeQuiz({ category: "Science" }),
      makeQuiz({ category: "Science" }),
      makeQuiz({ category: "Math" }),
    ]);
  });

  afterAll(async () => {
    await db.quizzes.clear();
  });

  it("renames all quizzes in a category", async () => {
    const count = await renameCategory("Science", "Biology");
    expect(count).toBe(2);

    const biology = await db.quizzes.where("category").equals("Biology").toArray();
    expect(biology).toHaveLength(2);
  });

  it("does not update non-target categories", async () => {
    await renameCategory("Science", "Biology");

    const math = await db.quizzes.where("category").equals("Math").toArray();
    expect(math).toHaveLength(1);
  });

  it("returns 0 when old name does not exist", async () => {
    const count = await renameCategory("NonExistent", "Something");
    expect(count).toBe(0);
  });

  it("returns 0 when oldName equals newName", async () => {
    const count = await renameCategory("Science", "Science");
    expect(count).toBe(0);
  });

  it("throws for invalid new name", async () => {
    await expect(renameCategory("Math", "")).rejects.toThrow();
  });

  it("returns 0 when no quizzes exist", async () => {
    await db.quizzes.clear();
    const count = await renameCategory("Science", "Biology");
    expect(count).toBe(0);
  });
});

describe("mergeCategories", () => {
  beforeEach(async () => {
    await db.quizzes.clear();
    await db.quizzes.bulkAdd([
      makeQuiz({ category: "Physics" }),
      makeQuiz({ category: "Physics" }),
      makeQuiz({ category: "Chemistry" }),
      makeQuiz({ category: "Biology" }),
    ]);
  });

  afterAll(async () => {
    await db.quizzes.clear();
  });

  it("moves quizzes from source to target", async () => {
    const count = await mergeCategories("Physics", "Chemistry");
    expect(count).toBe(2);

    const physicsQuizzes = await db.quizzes.where("category").equals("Physics").toArray();
    expect(physicsQuizzes).toHaveLength(0);

    const chemQuizzes = await db.quizzes.where("category").equals("Chemistry").toArray();
    expect(chemQuizzes).toHaveLength(3);
  });

  it("does not decrease total quiz count after merge", async () => {
    const before = await db.quizzes.count();
    await mergeCategories("Physics", "Chemistry");
    const after = await db.quizzes.count();
    expect(after).toBe(before);
  });

  it("does not update non-source categories", async () => {
    await mergeCategories("Physics", "Chemistry");

    const biology = await db.quizzes.where("category").equals("Biology").toArray();
    expect(biology).toHaveLength(1);
  });

  it("returns count of moved quizzes", async () => {
    const count = await mergeCategories("Physics", "Chemistry");
    expect(count).toBe(2);
  });

  it("throws when source equals target", async () => {
    await expect(mergeCategories("Physics", "Physics")).rejects.toThrow("同じです");
  });

  it("returns 0 when source is empty", async () => {
    const count = await mergeCategories("NonExistent", "Chemistry");
    expect(count).toBe(0);
  });

  it("returns 0 when no quizzes exist at all", async () => {
    await db.quizzes.clear();
    const count = await mergeCategories("NonExistent", "Chemistry");
    expect(count).toBe(0);
  });
});

describe("assignUncategorizedQuizzes", () => {
  beforeEach(async () => {
    await db.quizzes.clear();
    await db.quizzes.bulkAdd([
      makeQuiz({ category: "" }),
      makeQuiz({ category: "  " }),
      makeQuiz({ category: "Known" }),
    ]);
  });

  afterAll(async () => {
    await db.quizzes.clear();
  });

  it("assigns empty string category to target", async () => {
    const count = await assignUncategorizedQuizzes("Organized");
    expect(count).toBe(2);

    const organized = await db.quizzes.where("category").equals("Organized").toArray();
    expect(organized).toHaveLength(2);
  });

  it("returns 0 when no uncategorized quizzes exist", async () => {
    await db.quizzes.clear();
    await db.quizzes.bulkAdd([
      makeQuiz({ category: "Known" }),
    ]);
    const count = await assignUncategorizedQuizzes("Target");
    expect(count).toBe(0);
  });

  it("does not update already-categorized quizzes", async () => {
    await assignUncategorizedQuizzes("Organized");

    const known = await db.quizzes.where("category").equals("Known").toArray();
    expect(known).toHaveLength(1);
  });

  it("returns count of assigned quizzes", async () => {
    const count = await assignUncategorizedQuizzes("Organized");
    expect(count).toBe(2);
  });

  it("throws for invalid target name", async () => {
    await expect(assignUncategorizedQuizzes("")).rejects.toThrow();
  });
});
