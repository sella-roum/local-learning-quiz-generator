import { describe, it, expect } from "vitest";
import { buildQuizResult, buildTimedOutResult } from "@/lib/result-save";

describe("buildQuizResult", () => {
  it("should set isCorrect to true when selectedOptionIndex matches correctOptionIndex", () => {
    const result = buildQuizResult({
      quizId: 1,
      selectedOptionIndex: 2,
      correctOptionIndex: 2,
      sessionId: "session-1",
    });
    expect(result.isCorrect).toBe(true);
  });

  it("should set isCorrect to false when selectedOptionIndex does not match correctOptionIndex", () => {
    const result = buildQuizResult({
      quizId: 1,
      selectedOptionIndex: 1,
      correctOptionIndex: 2,
      sessionId: "session-1",
    });
    expect(result.isCorrect).toBe(false);
  });

  it("should preserve sessionId", () => {
    const result = buildQuizResult({
      quizId: 1,
      selectedOptionIndex: 0,
      correctOptionIndex: 0,
      sessionId: "session-abc",
    });
    expect(result.sessionId).toBe("session-abc");
  });

  it("should use custom answeredAt when provided", () => {
    const customDate = new Date("2026-01-01T00:00:00Z");
    const result = buildQuizResult({
      quizId: 1,
      selectedOptionIndex: 0,
      correctOptionIndex: 0,
      sessionId: "session-1",
      answeredAt: customDate,
    });
    expect(result.answeredAt).toBe(customDate);
  });

  it("should set answeredAt to a Date when not provided", () => {
    const result = buildQuizResult({
      quizId: 1,
      selectedOptionIndex: 0,
      correctOptionIndex: 0,
      sessionId: "session-1",
    });
    expect(result.answeredAt).toBeInstanceOf(Date);
  });
});

describe("buildTimedOutResult", () => {
  it("should set selectedOptionIndex to -1", () => {
    const result = buildTimedOutResult({
      quizId: 1,
      sessionId: "session-1",
    });
    expect(result.selectedOptionIndex).toBe(-1);
  });

  it("should set isCorrect to false", () => {
    const result = buildTimedOutResult({
      quizId: 1,
      sessionId: "session-1",
    });
    expect(result.isCorrect).toBe(false);
  });

  it("should preserve sessionId", () => {
    const result = buildTimedOutResult({
      quizId: 1,
      sessionId: "session-timeout",
    });
    expect(result.sessionId).toBe("session-timeout");
  });

  it("should use custom answeredAt when provided", () => {
    const customDate = new Date("2026-06-01T00:00:00Z");
    const result = buildTimedOutResult({
      quizId: 1,
      sessionId: "session-1",
      answeredAt: customDate,
    });
    expect(result.answeredAt).toBe(customDate);
  });

  it("should set answeredAt to a Date when not provided", () => {
    const result = buildTimedOutResult({
      quizId: 1,
      sessionId: "session-1",
    });
    expect(result.answeredAt).toBeInstanceOf(Date);
  });
});
