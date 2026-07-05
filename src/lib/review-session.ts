import { db } from "@/lib/db";
import { shuffleArray } from "@/lib/random";

export const RECENT_REVIEW_SESSION_LIMIT = 3;
export const REVIEW_SESSION_CATEGORY = "弱点復習";

export function selectRecentCompletedSessions<T extends { endedAt?: Date; startedAt: Date }>(
  sessions: T[],
  limit = RECENT_REVIEW_SESSION_LIMIT
): T[] {
  const completed = sessions.filter((s) => s.endedAt !== undefined);
  const sorted = [...completed].sort((a, b) => {
    const diff = b.startedAt.getTime() - a.startedAt.getTime();
    if (diff !== 0) return diff;
    return (b.endedAt?.getTime() ?? 0) - (a.endedAt?.getTime() ?? 0);
  });
  return sorted.slice(0, limit);
}

export function extractIncorrectQuizIdsFromResults(
  results: Array<{ quizId: number; isCorrect: boolean }>
): number[] {
  const seen = new Set<number>();
  const result: number[] = [];
  for (const r of results) {
    if (!r.isCorrect && Number.isFinite(r.quizId) && !seen.has(r.quizId)) {
      seen.add(r.quizId);
      result.push(r.quizId);
    }
  }
  return result;
}

export async function getRecentIncorrectQuizIds(): Promise<number[]> {
  const allSessions = await db.sessions.toArray();
  const recent = selectRecentCompletedSessions(allSessions);
  const sessionIds = recent.map((s) => s.id).filter(Boolean) as string[];
  if (sessionIds.length === 0) return [];

  const results = await db.results
    .where("sessionId")
    .anyOf(sessionIds)
    .toArray();

  const incorrectQuizIds = extractIncorrectQuizIdsFromResults(results);
  if (incorrectQuizIds.length === 0) return [];

  const existingQuizIds = new Set(
    (await db.quizzes.where("id").anyOf(incorrectQuizIds).toArray()).map((q) => q.id as number)
  );

  return incorrectQuizIds.filter((id) => existingQuizIds.has(id));
}

export async function getIncorrectQuizIdsForSession(sessionId: string): Promise<number[]> {
  const results = await db.results.where("sessionId").equals(sessionId).toArray();
  const incorrectQuizIds = extractIncorrectQuizIdsFromResults(results);
  if (incorrectQuizIds.length === 0) return [];

  const existingQuizIds = new Set(
    (await db.quizzes.where("id").anyOf(incorrectQuizIds).toArray()).map((q) => q.id as number)
  );

  return incorrectQuizIds.filter((id) => existingQuizIds.has(id));
}

export async function createReviewSessionFromQuizIds(input: {
  quizIds: number[];
  shuffle?: boolean;
}): Promise<string> {
  const { quizIds, shuffle } = input;

  if (quizIds.length === 0) {
    throw new Error("復習対象のクイズがありません");
  }

  const existing = await db.quizzes.where("id").anyOf(quizIds).toArray();
  const existingIds = Array.from(new Set(existing.map((q) => q.id as number)));

  if (existingIds.length === 0) {
    throw new Error("復習対象のクイズがありません");
  }

  const finalIds = shuffle ? shuffleArray(existingIds) : existingIds;

  const sessionId = crypto.randomUUID();
  await db.sessions.add({
    id: sessionId,
    startedAt: new Date(),
    quizIds: finalIds,
    category: REVIEW_SESSION_CATEGORY,
    totalQuestions: finalIds.length,
  });

  return sessionId;
}
