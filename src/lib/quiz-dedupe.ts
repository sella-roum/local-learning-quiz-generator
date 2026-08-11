export function normalizeForQuizDuplicateKey(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export function getQuizDuplicateKey(input: {
  question: string;
  options: string[];
  correctOptionIndex: number;
}): string {
  const normalizedQuestion = normalizeForQuizDuplicateKey(input.question);
  const normalizedOptions = input.options.map(normalizeForQuizDuplicateKey);
  return `question::${normalizedQuestion}|options::${normalizedOptions.join("||")}|correct::${input.correctOptionIndex}`;
}

export function mergeUniqueGeneratedQuizzes<T extends {
  question: string;
  options: string[];
  correctOptionIndex: number;
}>(
  existing: T[],
  incoming: T[]
): { merged: T[]; duplicateCount: number } {
  const existingKeys = new Set(existing.map(getQuizDuplicateKey));
  const merged = [...existing];
  let duplicateCount = 0;

  for (const item of incoming) {
    const key = getQuizDuplicateKey(item);
    if (existingKeys.has(key)) {
      duplicateCount++;
    } else {
      existingKeys.add(key);
      merged.push(item);
    }
  }

  return { merged, duplicateCount };
}
