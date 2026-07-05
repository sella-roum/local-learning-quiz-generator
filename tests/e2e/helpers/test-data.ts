export const MOCK_TEXT_FILE_CONTENT = "This is a test text file for E2E testing of the quiz generator application.";

export const MOCK_KEYWORDS_SUMMARY_RESPONSE = {
  data: {
    keywords: ["JavaScript", "IndexedDB", "Quiz"],
    summary: "テスト用の概要です。",
    structure: "テスト用の構成です。",
  },
  meta: {
    modelId: "e2e-mock-model",
    fallbackUsed: false,
    elapsedMs: 1,
  },
};

export const MOCK_GENERATE_QUIZ_RESPONSE = {
  data: {
    quizzes: [
      {
        id: "mock-quiz-1",
        question: "IndexedDBは何のために使われますか？",
        options: ["ブラウザ内保存", "画像生成", "メール送信", "CSS変換"],
        correctOptionIndex: 0,
        explanation: "IndexedDBはブラウザ内で構造化データを保存するために使われます。",
        category: "E2E",
        difficulty: "medium",
        keyword: "IndexedDB",
      },
    ],
  },
  meta: {
    modelId: "e2e-mock-model",
    fallbackUsed: false,
    rejectedCount: 0,
    elapsedMs: 1,
  },
};

export const MOCK_QUIZZES = [
  {
    id: 1,
    category: "E2E",
    question: "Playwrightは何に使われるツールですか？",
    options: ["ブラウザテスト自動化", "画像編集", "データベース管理", "メール送信"],
    correctOptionIndex: 0,
    explanation: "Playwrightはブラウザテスト自動化のためのツールです。",
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    sourceFileName: "test-e2e.txt",
    generationModel: "e2e-mock-model",
    generationPromptVersion: "v1",
    generationOptions: { difficulty: "medium", requestedCount: 5 },
    generatedAt: new Date("2026-01-01T00:00:00Z"),
    generationSource: "manual" as const,
    fallbackUsed: false,
  },
];

export const MOCK_SESSION = {
  id: "e2e-session-1",
  startedAt: new Date("2026-01-01T00:00:00Z"),
  endedAt: new Date("2026-01-01T00:01:00Z"),
  quizIds: [1],
  category: "E2E",
  totalQuestions: 1,
};

export const MOCK_IN_PROGRESS_SESSION = {
  id: "e2e-session-1",
  startedAt: new Date("2026-01-01T00:00:00Z"),
  endedAt: undefined,
  quizIds: [1],
  category: "E2E",
  totalQuestions: 1,
};

export const MOCK_RESULTS = [
  {
    quizId: 1,
    selectedOptionIndex: 0,
    isCorrect: true,
    answeredAt: new Date("2026-01-01T00:00:30Z"),
    sessionId: "e2e-session-1",
  },
];

export const MOCK_EXPORT_JSON = {
  version: "1.0",
  exportedAt: "2026-01-01T00:00:00.000Z",
  quizzes: [
    {
      category: "E2E",
      question: "Playwrightは何に使われるツールですか？",
      options: ["ブラウザテスト自動化", "画像編集", "データベース管理", "メール送信"],
      correctOptionIndex: 0,
      explanation: "Playwrightはブラウザテスト自動化のためのツールです。",
      generatedAt: "2026-01-01T00:00:00.000Z",
      generationModel: "e2e-mock-model",
      generationSource: "manual",
    },
  ],
};
