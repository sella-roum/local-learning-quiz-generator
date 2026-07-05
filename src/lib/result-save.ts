import type { Result } from "@/lib/db";

export function buildQuizResult(input: {
  quizId: number;
  selectedOptionIndex: number;
  correctOptionIndex: number;
  sessionId: string;
  answeredAt?: Date;
}): Result {
  return {
    quizId: input.quizId,
    selectedOptionIndex: input.selectedOptionIndex,
    isCorrect: input.selectedOptionIndex === input.correctOptionIndex,
    answeredAt: input.answeredAt ?? new Date(),
    sessionId: input.sessionId,
  };
}

export function buildTimedOutResult(input: {
  quizId: number;
  sessionId: string;
  answeredAt?: Date;
}): Result {
  return {
    quizId: input.quizId,
    selectedOptionIndex: -1,
    isCorrect: false,
    answeredAt: input.answeredAt ?? new Date(),
    sessionId: input.sessionId,
  };
}
