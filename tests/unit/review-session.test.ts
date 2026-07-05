import { describe, it, expect } from "vitest";
import {
  selectRecentCompletedSessions,
  extractIncorrectQuizIdsFromResults,
} from "@/lib/review-session";

interface TestSession {
  endedAt?: Date;
  startedAt: Date;
}

function makeSession(overrides: Partial<TestSession>): TestSession {
  return {
    startedAt: new Date("2026-01-01T00:00:00Z"),
    ...overrides,
  };
}

describe("selectRecentCompletedSessions", () => {
  it("returns only completed sessions", () => {
    const sessions = [
      makeSession({ startedAt: new Date("2026-01-03T00:00:00Z") }),
      makeSession({
        startedAt: new Date("2026-01-02T00:00:00Z"),
        endedAt: new Date("2026-01-02T01:00:00Z"),
      }),
      makeSession({
        startedAt: new Date("2026-01-01T00:00:00Z"),
        endedAt: new Date("2026-01-01T01:00:00Z"),
      }),
    ];
    const result = selectRecentCompletedSessions(sessions, 10);
    expect(result).toHaveLength(2);
    expect(result[0].startedAt).toEqual(new Date("2026-01-02T00:00:00Z"));
    expect(result[1].startedAt).toEqual(new Date("2026-01-01T00:00:00Z"));
  });

  it("limits to 3 recent sessions by default", () => {
    const sessions = Array.from({ length: 5 }, (_, i) =>
      makeSession({
        startedAt: new Date(`2026-01-${5 - i}T00:00:00Z`),
        endedAt: new Date(`2026-01-${5 - i}T01:00:00Z`),
      })
    );
    const result = selectRecentCompletedSessions(sessions);
    expect(result).toHaveLength(3);
  });

  it("excludes incomplete sessions", () => {
    const sessions = [
      makeSession({
        startedAt: new Date("2026-01-03T00:00:00Z"),
        endedAt: new Date("2026-01-03T01:00:00Z"),
      }),
      makeSession({ startedAt: new Date("2026-01-02T00:00:00Z") }),
      makeSession({
        startedAt: new Date("2026-01-01T00:00:00Z"),
        endedAt: new Date("2026-01-01T01:00:00Z"),
      }),
    ];
    const result = selectRecentCompletedSessions(sessions, 10);
    expect(result).toHaveLength(2);
    expect(result.find((s) => s.endedAt === undefined)).toBeUndefined();
  });

  it("returns empty array when no completed sessions", () => {
    const sessions = [
      makeSession({ startedAt: new Date("2026-01-01T00:00:00Z") }),
    ];
    const result = selectRecentCompletedSessions(sessions);
    expect(result).toEqual([]);
  });

  it("sorts by startedAt descending, then endedAt descending for ties", () => {
    const sessions = [
      makeSession({
        startedAt: new Date("2026-01-01T00:00:00Z"),
        endedAt: new Date("2026-01-01T02:00:00Z"),
      }),
      makeSession({
        startedAt: new Date("2026-01-01T00:00:00Z"),
        endedAt: new Date("2026-01-01T01:00:00Z"),
      }),
    ];
    const result = selectRecentCompletedSessions(sessions, 10);
    expect(result).toHaveLength(2);
    expect(result[0].endedAt).toEqual(new Date("2026-01-01T02:00:00Z"));
  });

  it("does not mutate the input array", () => {
    const sessions = [
      makeSession({
        startedAt: new Date("2026-01-02T00:00:00Z"),
        endedAt: new Date("2026-01-02T01:00:00Z"),
      }),
      makeSession({
        startedAt: new Date("2026-01-01T00:00:00Z"),
        endedAt: new Date("2026-01-01T01:00:00Z"),
      }),
    ];
    const copy = [...sessions];
    selectRecentCompletedSessions(sessions, 10);
    expect(sessions).toEqual(copy);
  });
});

describe("extractIncorrectQuizIdsFromResults", () => {
  it("extracts only incorrect quiz IDs", () => {
    const results = [
      { quizId: 1, isCorrect: true },
      { quizId: 2, isCorrect: false },
      { quizId: 3, isCorrect: true },
      { quizId: 4, isCorrect: false },
    ];
    expect(extractIncorrectQuizIdsFromResults(results)).toEqual([2, 4]);
  });

  it("deduplicates quiz IDs", () => {
    const results = [
      { quizId: 1, isCorrect: false },
      { quizId: 1, isCorrect: false },
      { quizId: 2, isCorrect: false },
    ];
    expect(extractIncorrectQuizIdsFromResults(results)).toEqual([1, 2]);
  });

  it("maintains insertion order", () => {
    const results = [
      { quizId: 3, isCorrect: false },
      { quizId: 1, isCorrect: false },
      { quizId: 2, isCorrect: false },
    ];
    expect(extractIncorrectQuizIdsFromResults(results)).toEqual([3, 1, 2]);
  });

  it("filters out non-numeric quizIds", () => {
    const results = [
      { quizId: 1, isCorrect: false },
      { quizId: NaN, isCorrect: false },
      { quizId: 2, isCorrect: false },
    ] as Array<{ quizId: number; isCorrect: boolean }>;
    expect(extractIncorrectQuizIdsFromResults(results)).toEqual([1, 2]);
  });

  it("returns empty array when all correct", () => {
    const results = [
      { quizId: 1, isCorrect: true },
      { quizId: 2, isCorrect: true },
    ];
    expect(extractIncorrectQuizIdsFromResults(results)).toEqual([]);
  });

  it("does not mutate the input array", () => {
    const results = [
      { quizId: 1, isCorrect: false },
      { quizId: 2, isCorrect: true },
    ];
    const copy = [...results];
    extractIncorrectQuizIdsFromResults(results);
    expect(results).toEqual(copy);
  });
});
