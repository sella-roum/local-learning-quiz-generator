import { describe, it, expect } from "vitest";
import {
  normalizeForQuizDuplicateKey,
  getQuizDuplicateKey,
  mergeUniqueGeneratedQuizzes,
} from "@/lib/quiz-dedupe";

describe("normalizeForQuizDuplicateKey", () => {
  it("trims whitespace", () => {
    expect(normalizeForQuizDuplicateKey("  hello  ")).toBe("hello");
  });

  it("collapses multiple spaces", () => {
    expect(normalizeForQuizDuplicateKey("hello   world")).toBe("hello world");
  });

  it("lowercases", () => {
    expect(normalizeForQuizDuplicateKey("Hello World")).toBe("hello world");
  });
});

describe("getQuizDuplicateKey", () => {
  it("generates a consistent key", () => {
    const key = getQuizDuplicateKey({
      question: "What is X?",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 1,
    });
    expect(key).toBe("question::what is x?|options::a||b||c||d|correct::1");
  });

  it("treats whitespace differences as same", () => {
    const key1 = getQuizDuplicateKey({
      question: "What is X?",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 1,
    });
    const key2 = getQuizDuplicateKey({
      question: "  What   is X?  ",
      options: [" A", "B ", "C", "D"],
      correctOptionIndex: 1,
    });
    expect(key1).toBe(key2);
  });

  it("treats case differences as same", () => {
    const key1 = getQuizDuplicateKey({
      question: "What is X?",
      options: ["Option A", "Option B", "Option C", "Option D"],
      correctOptionIndex: 1,
    });
    const key2 = getQuizDuplicateKey({
      question: "what is x?",
      options: ["option a", "option b", "option c", "option d"],
      correctOptionIndex: 1,
    });
    expect(key1).toBe(key2);
  });

  it("treats different option order as different", () => {
    const key1 = getQuizDuplicateKey({
      question: "What is X?",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 0,
    });
    const key2 = getQuizDuplicateKey({
      question: "What is X?",
      options: ["B", "A", "C", "D"],
      correctOptionIndex: 0,
    });
    expect(key1).not.toBe(key2);
  });

  it("treats different correctOptionIndex as different", () => {
    const key1 = getQuizDuplicateKey({
      question: "What is X?",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 0,
    });
    const key2 = getQuizDuplicateKey({
      question: "What is X?",
      options: ["A", "B", "C", "D"],
      correctOptionIndex: 1,
    });
    expect(key1).not.toBe(key2);
  });
});

describe("mergeUniqueGeneratedQuizzes", () => {
  it("adds non-duplicate incoming quizzes", () => {
    const existing = [
      { question: "Q1", options: ["A", "B", "C", "D"], correctOptionIndex: 0 },
    ];
    const incoming = [
      { question: "Q2", options: ["A", "B", "C", "D"], correctOptionIndex: 0 },
    ];
    const { merged, duplicateCount } = mergeUniqueGeneratedQuizzes(existing, incoming);
    expect(merged).toHaveLength(2);
    expect(duplicateCount).toBe(0);
  });

  it("filters duplicate incoming quizzes", () => {
    const existing = [
      { question: "Q1", options: ["A", "B", "C", "D"], correctOptionIndex: 0 },
    ];
    const incoming = [
      { question: "Q1", options: ["A", "B", "C", "D"], correctOptionIndex: 0 },
      { question: "Q2", options: ["A", "B", "C", "D"], correctOptionIndex: 0 },
    ];
    const { merged, duplicateCount } = mergeUniqueGeneratedQuizzes(existing, incoming);
    expect(merged).toHaveLength(2);
    expect(duplicateCount).toBe(1);
  });

  it("preserves existing order", () => {
    const existing = [
      { question: "Q1", options: ["A", "B", "C", "D"], correctOptionIndex: 0 },
      { question: "Q2", options: ["A", "B", "C", "D"], correctOptionIndex: 0 },
    ];
    const incoming = [
      { question: "Q3", options: ["A", "B", "C", "D"], correctOptionIndex: 0 },
    ];
    const { merged } = mergeUniqueGeneratedQuizzes(existing, incoming);
    expect(merged[0].question).toBe("Q1");
    expect(merged[1].question).toBe("Q2");
    expect(merged[2].question).toBe("Q3");
  });

  it("does not mutate input arrays", () => {
    const existing = [
      { question: "Q1", options: ["A", "B", "C", "D"], correctOptionIndex: 0 },
    ];
    const incoming = [
      { question: "Q1", options: ["A", "B", "C", "D"], correctOptionIndex: 0 },
    ];
    const existingCopy = [...existing];
    const incomingCopy = [...incoming];
    mergeUniqueGeneratedQuizzes(existing, incoming);
    expect(existing).toEqual(existingCopy);
    expect(incoming).toEqual(incomingCopy);
  });

  it("keeps a deselected duplicate out of the save list after regeneration", () => {
    const generated = [
      { question: "A", options: ["A1", "A2", "A3", "A4"], correctOptionIndex: 0 },
      { question: "B", options: ["B1", "B2", "B3", "B4"], correctOptionIndex: 0 },
    ];
    const selectedForSave = [generated[1]];
    const incoming = [
      { question: "A", options: ["A1", "A2", "A3", "A4"], correctOptionIndex: 0 },
      { question: "C", options: ["C1", "C2", "C3", "C4"], correctOptionIndex: 0 },
    ];

    const { merged: mergedGenerated } = mergeUniqueGeneratedQuizzes(
      generated,
      incoming
    );
    const newlyAdded = mergedGenerated.slice(generated.length);
    const { merged: mergedSave } = mergeUniqueGeneratedQuizzes(
      selectedForSave,
      newlyAdded
    );

    expect(mergedGenerated.map((quiz) => quiz.question)).toEqual(["A", "B", "C"]);
    expect(mergedSave.map((quiz) => quiz.question)).toEqual(["B", "C"]);
  });
});
