import { describe, it, expect } from "vitest";
import {
  convertQuizToExportFormat,
  generateExportJson,
  validateImportedJson,
  convertImportedQuizToDbFormat,
  createQuizDuplicateKey,
  type ExportedQuiz,
  type QuizExportFile,
} from "@/lib/quiz-export-import";
import type { Quiz } from "@/lib/db";

function makeQuiz(overrides: Partial<Quiz> = {}): Quiz {
  return {
    id: 1,
    fileId: undefined,
    category: "一般",
    question: "Test question?",
    options: ["A", "B", "C", "D"],
    correctOptionIndex: 0,
    explanation: "Test explanation.",
    createdAt: new Date("2026-06-28T12:00:00Z"),
    updatedAt: new Date("2026-06-28T12:00:00Z"),
    ...overrides,
  };
}

describe("convertQuizToExportFormat", () => {
  it("converts quiz to export format without dates", () => {
    const quiz = makeQuiz();
    const exported = convertQuizToExportFormat(quiz);
    expect(exported.question).toBe("Test question?");
    expect(exported.options).toEqual(["A", "B", "C", "D"]);
    expect(exported.correctOptionIndex).toBe(0);
    expect(exported.explanation).toBe("Test explanation.");
    // Should NOT contain date fields
    const record = exported as unknown as Record<string, unknown>;
    expect(record.createdAt).toBeUndefined();
    expect(record.updatedAt).toBeUndefined();
  });
});

describe("generateExportJson", () => {
  it("generates valid JSON with ISO date string", () => {
    const quizzes = [makeQuiz()];
    const json = generateExportJson(quizzes);
    const parsed: QuizExportFile = JSON.parse(json);
    expect(parsed.version).toBe("1.0");
    expect(parsed.exportedAt).toBeTypeOf("string");
    // exportedAt should be a valid ISO string (parseable and round-trippable)
    const parsedTs = Date.parse(parsed.exportedAt);
    expect(Number.isNaN(parsedTs)).toBe(false);
    expect(new Date(parsedTs).toISOString()).toBe(parsed.exportedAt);
    expect(parsed.quizzes).toHaveLength(1);
    expect(parsed.quizzes[0].question).toBe("Test question?");
  });
});

describe("validateImportedJson", () => {
  it("validates a correct import file", () => {
    const data: QuizExportFile = {
      version: "1.0",
      exportedAt: "2026-06-28T00:00:00.000Z",
      quizzes: [
        {
          category: "一般",
          question: "Q1?",
          options: ["A", "B", "C", "D"],
          correctOptionIndex: 0,
          explanation: "E1",
        },
      ],
    };
    const result = validateImportedJson(JSON.stringify(data));
    expect(result.valid).toBe(true);
  });

  it.each([0, 1, 2, 3])("preserves valid answer index %i", (correctOptionIndex) => {
    const json = generateExportJson([makeQuiz({ correctOptionIndex })]);
    const result = validateImportedJson(json);
    expect(result.valid).toBe(true);
    expect(result.data?.quizzes[0].correctOptionIndex).toBe(correctOptionIndex);
  });

  it.each([-1, 0.5, 3.5, 4])("rejects invalid answer index %s in the second quiz", (correctOptionIndex) => {
    const json = generateExportJson([makeQuiz(), makeQuiz({ correctOptionIndex })]);
    expect(validateImportedJson(json)).toEqual({
      valid: false,
      error: "クイズ #2: 正解の選択肢が不正です",
    });
  });

  it("rejects unsupported version", () => {
    const data = { version: "0.5", exportedAt: "2026-01-01T00:00:00Z", quizzes: [] };
    const result = validateImportedJson(JSON.stringify(data));
    expect(result.valid).toBe(false);
  });

  it("rejects missing quizzes array", () => {
    const data = { version: "1.0", exportedAt: "2026-01-01T00:00:00Z" };
    const result = validateImportedJson(JSON.stringify(data));
    expect(result.valid).toBe(false);
  });

  it("rejects invalid JSON", () => {
    const result = validateImportedJson("not json");
    expect(result.valid).toBe(false);
  });
});

describe("convertImportedQuizToDbFormat", () => {
  it("creates DB record with fresh Date objects", () => {
    const imported = {
      category: "Science",
      question: "Test?",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 2,
      explanation: "Exp",
    };
    const dbQuiz = convertImportedQuizToDbFormat(imported);
    expect(dbQuiz.question).toBe("Test?");
    expect(dbQuiz.category).toBe("Science");
    expect(dbQuiz.createdAt).toBeInstanceOf(Date);
    expect(dbQuiz.updatedAt).toBeInstanceOf(Date);
    // createdAt/updatedAt should be recent (within 10s)
    const now = Date.now();
    expect(dbQuiz.createdAt.getTime()).toBeGreaterThan(now - 10000);
    expect(dbQuiz.updatedAt.getTime()).toBeGreaterThan(now - 10000);
  });
});

describe("createQuizDuplicateKey", () => {
  it("creates stable key from quiz content", () => {
    const key1 = createQuizDuplicateKey({
      question: "  What is this?  ",
      options: ["  A  ", "B", "C", "D"],
      correctOptionIndex: 0,
    });
    const key2 = createQuizDuplicateKey({
      question: "What is this?",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 0,
    });
    // Whitespace should be trimmed, so keys should be equal
    expect(key1).toBe(key2);
  });

  it("produces different keys for different questions", () => {
    const key1 = createQuizDuplicateKey({
      question: "Question A",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 0,
    });
    const key2 = createQuizDuplicateKey({
      question: "Question B",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 0,
    });
    expect(key1).not.toBe(key2);
  });

  it("produces different keys for different correct indexes", () => {
    const key1 = createQuizDuplicateKey({
      question: "Q",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 0,
    });
    const key2 = createQuizDuplicateKey({
      question: "Q",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 1,
    });
    expect(key1).not.toBe(key2);
  });

  it("handles undefined options gracefully", () => {
    const key = createQuizDuplicateKey({
      question: "Q",
      options: undefined,
      correctOptionIndex: 0,
    });
    const parsed = JSON.parse(key);
    expect(parsed.options).toEqual([]);
  });

  it("handles non-string options elements gracefully", () => {
    const key = createQuizDuplicateKey({
      question: "Q",
      options: [42, true, null] as unknown as string[],
      correctOptionIndex: 0,
    });
    const parsed = JSON.parse(key);
    expect(parsed.options).toEqual(["", "", ""]);
  });

  it("handles non-string question gracefully", () => {
    const key = createQuizDuplicateKey({
      question: 123 as unknown as string,
      options: ["A", "B"],
      correctOptionIndex: 0,
    });
    const parsed = JSON.parse(key);
    expect(parsed.question).toBe("");
  });

  it("handles non-number correctOptionIndex gracefully", () => {
    const key = createQuizDuplicateKey({
      question: "Q",
      options: ["A", "B"],
      correctOptionIndex: "0" as unknown as number,
    });
    const parsed = JSON.parse(key);
    expect(parsed.correctOptionIndex).toBe(-1);
  });
});

describe("v3 quiz export metadata", () => {
  it("includes generation metadata in export", () => {
    const quiz = makeQuiz({
      sourceFileName: "test.txt",
      generationModel: "gemini-3.5-flash",
      generationPromptVersion: "quiz-generation-v1",
      generationOptions: { difficulty: "medium", requestedCount: 5 },
      generatedAt: new Date("2026-07-04T12:00:00Z"),
      generationSource: "single-file",
      fallbackUsed: false,
    });
    const exported = convertQuizToExportFormat(quiz);
    expect(exported.sourceFileName).toBe("test.txt");
    expect(exported.generationModel).toBe("gemini-3.5-flash");
    expect(exported.generationPromptVersion).toBe("quiz-generation-v1");
    expect(exported.generationOptions?.difficulty).toBe("medium");
    expect(exported.generatedAt).toBe("2026-07-04T12:00:00.000Z");
    expect(exported.generationSource).toBe("single-file");
    expect(exported.fallbackUsed).toBe(false);
  });

  it("exports generatedAt as ISO string", () => {
    const quiz = makeQuiz({
      generatedAt: new Date("2026-07-04T12:00:00Z"),
    });
    const exported = convertQuizToExportFormat(quiz);
    expect(exported.generatedAt).toBe("2026-07-04T12:00:00.000Z");
  });

  it("omits generatedAt if not set", () => {
    const quiz = makeQuiz({ generatedAt: undefined });
    const exported = convertQuizToExportFormat(quiz);
    expect(exported.generatedAt).toBeUndefined();
  });

  it("includes metadata in JSON export string", () => {
    const quiz = makeQuiz({
      sourceFileName: "test.txt",
      generationModel: "gemini-3.5-flash",
      generatedAt: new Date("2026-07-04T12:00:00Z"),
    });
    const json = generateExportJson([quiz]);
    const parsed = JSON.parse(json);
    expect(parsed.quizzes[0].sourceFileName).toBe("test.txt");
    expect(parsed.quizzes[0].generationModel).toBe("gemini-3.5-flash");
    expect(parsed.quizzes[0].generatedAt).toBe("2026-07-04T12:00:00.000Z");
  });
});

describe("v3 import metadata sanitization", () => {
  it("rejects generationOptions if it is an array", () => {
    const dbQuiz = convertImportedQuizToDbFormat({
      category: "一般",
      question: "Test?",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 0,
      generationOptions: [] as unknown as ExportedQuiz["generationOptions"],
    });
    expect(dbQuiz.generationOptions).toBeUndefined();
  });

  it("rejects generationOptions.difficulty with invalid value", () => {
    const dbQuiz = convertImportedQuizToDbFormat({
      category: "一般",
      question: "Test?",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 0,
      generationOptions: { difficulty: "impossible" as "easy" },
    });
    expect(dbQuiz.generationOptions?.difficulty).toBeUndefined();
  });

  it("rejects generationOptions.requestedCount if it is a string", () => {
    const dbQuiz = convertImportedQuizToDbFormat({
      category: "一般",
      question: "Test?",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 0,
      generationOptions: { requestedCount: "5" as unknown as number },
    });
    expect(dbQuiz.generationOptions?.requestedCount).toBeUndefined();
  });

  it("rejects fallbackUsed if it is not boolean", () => {
    const dbQuiz = convertImportedQuizToDbFormat({
      category: "一般",
      question: "Test?",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 0,
      fallbackUsed: "true" as unknown as boolean,
    });
    expect(dbQuiz.fallbackUsed).toBeUndefined();
  });

  it("rejects empty generationModel", () => {
    const dbQuiz = convertImportedQuizToDbFormat({
      category: "一般",
      question: "Test?",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 0,
      generationModel: "  ",
    });
    expect(dbQuiz.generationModel).toBeUndefined();
  });

  it("always sets generationSource to import regardless of source value", () => {
    const dbQuiz = convertImportedQuizToDbFormat({
      category: "一般",
      question: "Test?",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 0,
      generationSource: "single-file",
    });
    expect(dbQuiz.generationSource).toBe("import");
  });

  it("does not crash import with invalid metadata", () => {
    const dbQuiz = convertImportedQuizToDbFormat({
      category: "一般",
      question: "Test?",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 0,
      generationModel: 42 as unknown as string,
      generationOptions: "bad" as unknown as ExportedQuiz["generationOptions"],
      fallbackUsed: "yes" as unknown as boolean,
    });
    expect(dbQuiz).toBeDefined();
    expect(dbQuiz.generationModel).toBeUndefined();
    expect(dbQuiz.generationOptions).toBeUndefined();
    expect(dbQuiz.fallbackUsed).toBeUndefined();
  });
});

describe("v3 quiz import metadata", () => {
  it("restores generatedAt as Date from ISO string", () => {
    const imported = {
      category: "一般",
      question: "Test?",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 0,
      explanation: "Exp",
      generatedAt: "2026-07-04T12:00:00.000Z",
    };
    const dbQuiz = convertImportedQuizToDbFormat(imported);
    expect(dbQuiz.generatedAt).toBeInstanceOf(Date);
    expect(dbQuiz.generatedAt?.toISOString()).toBe("2026-07-04T12:00:00.000Z");
  });

  it("sets generationSource to import", () => {
    const imported = {
      category: "一般",
      question: "Test?",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 0,
    };
    const dbQuiz = convertImportedQuizToDbFormat(imported);
    expect(dbQuiz.generationSource).toBe("import");
  });

  it("handles invalid generatedAt string gracefully", () => {
    const imported = {
      category: "一般",
      question: "Test?",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 0,
      generatedAt: "not-a-date",
    };
    const dbQuiz = convertImportedQuizToDbFormat(imported);
    expect(dbQuiz.generatedAt).toBeUndefined();
  });

  it("includes generation metadata fields", () => {
    const imported = {
      category: "一般",
      question: "Test?",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 0,
      sourceFileName: "test.txt",
      generationModel: "gemini-3.5-flash",
      generationPromptVersion: "quiz-generation-v1",
      generationOptions: { difficulty: "hard" as const, requestedCount: 3 },
      fallbackUsed: true,
    };
    const dbQuiz = convertImportedQuizToDbFormat(imported);
    expect(dbQuiz.sourceFileName).toBe("test.txt");
    expect(dbQuiz.generationModel).toBe("gemini-3.5-flash");
    expect(dbQuiz.generationPromptVersion).toBe("quiz-generation-v1");
    expect(dbQuiz.generationOptions?.difficulty).toBe("hard");
    expect(dbQuiz.fallbackUsed).toBe(true);
  });
});
