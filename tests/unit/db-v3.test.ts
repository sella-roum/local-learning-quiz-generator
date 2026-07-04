import { describe, it, expect } from "vitest";
import { type FileItem, type Quiz } from "@/lib/db";
import { convertImportedQuizToDbFormat } from "@/lib/quiz-export-import";

// Schema-level tests — validate interfaces without needing IndexedDB
describe("FileItem v3 fields", () => {
  it("allows creation with only v2 fields", () => {
    const item: FileItem = {
      name: "test.txt",
      type: "text/plain",
      size: 100,
      blob: new Blob(["test"]),
      keywords: ["test"],
      uploadedAt: new Date(),
    };
    expect(item.name).toBe("test.txt");
    // v3 fields are optional
    expect(item.analysisStatus).toBeUndefined();
    expect(item.analysisError).toBeUndefined();
  });

  it("allows v3 analysis fields", () => {
    const item: FileItem = {
      name: "test.txt",
      type: "text/plain",
      size: 100,
      blob: new Blob(["test"]),
      keywords: [],
      uploadedAt: new Date(),
      analysisStatus: "pending",
      analysisStartedAt: new Date(),
      analysisPromptVersion: "keyword-summary-v1",
    };
    expect(item.analysisStatus).toBe("pending");
    expect(item.analysisStartedAt).toBeInstanceOf(Date);
  });

  it("allows success state with optional fields", () => {
    const item: FileItem = {
      name: "test.txt",
      type: "text/plain",
      size: 100,
      blob: new Blob(["test"]),
      keywords: ["keyword1"],
      summary: "test summary",
      uploadedAt: new Date(),
      analysisStatus: "success",
      analysisModel: "gemini-3.5-flash",
      analyzedAt: new Date(),
    };
    expect(item.analysisStatus).toBe("success");
  });

  it("allows failed state with error", () => {
    const item: FileItem = {
      name: "test.txt",
      type: "text/plain",
      size: 100,
      blob: new Blob(["test"]),
      keywords: [],
      uploadedAt: new Date(),
      analysisStatus: "failed",
      analysisError: "API key missing",
    };
    expect(item.analysisStatus).toBe("failed");
    expect(item.analysisError).toBe("API key missing");
  });
});

describe("Quiz v3 fields", () => {
  it("allows creation with only v2 fields", () => {
    const quiz: Quiz = {
      category: "一般",
      question: "Test?",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    expect(quiz.question).toBe("Test?");
    expect(quiz.generationModel).toBeUndefined();
    expect(quiz.generationSource).toBeUndefined();
  });

  it("allows generation metadata fields", () => {
    const now = new Date();
    const quiz: Quiz = {
      category: "一般",
      question: "Test?",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 0,
      createdAt: now,
      updatedAt: now,
      sourceFileName: "test.txt",
      generationModel: "gemini-3.5-flash",
      generationPromptVersion: "quiz-generation-v1",
      generationOptions: {
        difficulty: "medium",
        requestedCount: 5,
      },
      generatedAt: now,
      generationSource: "single-file",
      fallbackUsed: false,
    };
    expect(quiz.generationModel).toBe("gemini-3.5-flash");
    expect(quiz.generationSource).toBe("single-file");
    expect(quiz.fallbackUsed).toBe(false);
  });

  it("handles generationSource variants", () => {
    const now = new Date();
    const urls: Array<Quiz["generationSource"]> = [
      "single-file",
      "multi-file",
      "import",
      "manual",
    ];
    for (const source of urls) {
      const quiz: Quiz = {
        category: "一般",
        question: "Test?",
        options: ["A", "B", "C", "D"],
        correctOptionIndex: 0,
        createdAt: now,
        updatedAt: now,
        generationSource: source,
      };
      expect(quiz.generationSource).toBe(source);
    }
  });
});

describe("Date serialization for import/export", () => {
  it("converts generatedAt to ISO string for export", () => {
    const date = new Date("2026-07-04T12:00:00Z");
    const isoString = date.toISOString();
    expect(typeof isoString).toBe("string");
    expect(new Date(isoString).getTime()).toBe(date.getTime());
  });

  it("restores ISO string to Date on import", () => {
    const isoString = "2026-07-04T12:00:00.000Z";
    const restored = new Date(isoString);
    expect(restored).toBeInstanceOf(Date);
    expect(restored.toISOString()).toBe(isoString);
  });

  it("handles invalid ISO string gracefully", () => {
    const quiz = convertImportedQuizToDbFormat({
      category: "一般",
      question: "Test?",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 0,
      generatedAt: "not-a-date",
    });
    expect(quiz.generatedAt).toBeUndefined();
  });
});
