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

export const MOCK_MULTI_CATEGORY_QUIZZES = [
  {
    id: 1,
    category: "Science",
    question: "Question about Science 1",
    options: ["A1", "B1", "C1", "D1"],
    correctOptionIndex: 0,
    explanation: "exp1",
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    sourceFileName: "test.txt",
    generationModel: "e2e-mock",
    generationPromptVersion: "v1",
    generationOptions: { difficulty: "medium", requestedCount: 5 },
    generatedAt: new Date("2026-01-01T00:00:00Z"),
    generationSource: "manual" as const,
    fallbackUsed: false,
  },
  {
    id: 2,
    category: "Science",
    question: "Question about Science 2",
    options: ["A2", "B2", "C2", "D2"],
    correctOptionIndex: 1,
    explanation: "exp2",
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    sourceFileName: "test.txt",
    generationModel: "e2e-mock",
    generationPromptVersion: "v1",
    generationOptions: { difficulty: "medium", requestedCount: 5 },
    generatedAt: new Date("2026-01-01T00:00:00Z"),
    generationSource: "manual" as const,
    fallbackUsed: false,
  },
  {
    id: 3,
    category: "Math",
    question: "Question about Math",
    options: ["A3", "B3", "C3", "D3"],
    correctOptionIndex: 0,
    explanation: "exp3",
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    sourceFileName: "test.txt",
    generationModel: "e2e-mock",
    generationPromptVersion: "v1",
    generationOptions: { difficulty: "medium", requestedCount: 5 },
    generatedAt: new Date("2026-01-01T00:00:00Z"),
    generationSource: "manual" as const,
    fallbackUsed: false,
  },
  {
    id: 4,
    category: "",
    question: "Uncategorized question",
    options: ["A4", "B4", "C4", "D4"],
    correctOptionIndex: 0,
    explanation: "exp4",
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    sourceFileName: "test.txt",
    generationModel: "e2e-mock",
    generationPromptVersion: "v1",
    generationOptions: { difficulty: "medium", requestedCount: 5 },
    generatedAt: new Date("2026-01-01T00:00:00Z"),
    generationSource: "manual" as const,
    fallbackUsed: false,
  },
];

export const MOCK_COMPLETED_SESSION_1 = {
  id: "completed-session-1",
  startedAt: new Date("2026-01-03T00:00:00Z"),
  endedAt: new Date("2026-01-03T00:01:00Z"),
  quizIds: [1, 2],
  category: "Science",
  totalQuestions: 2,
};

export const MOCK_COMPLETED_SESSION_2 = {
  id: "completed-session-2",
  startedAt: new Date("2026-01-02T00:00:00Z"),
  endedAt: new Date("2026-01-02T00:01:00Z"),
  quizIds: [1, 3],
  category: "一般",
  totalQuestions: 2,
};

export const MOCK_COMPLETED_SESSION_3 = {
  id: "completed-session-3",
  startedAt: new Date("2026-01-01T00:00:00Z"),
  endedAt: new Date("2026-01-01T00:01:00Z"),
  quizIds: [2, 3],
  category: "一般",
  totalQuestions: 2,
};

export const MOCK_COMPLETED_SESSION_4 = {
  id: "completed-session-4",
  startedAt: new Date("2025-12-31T00:00:00Z"),
  endedAt: new Date("2025-12-31T00:01:00Z"),
  quizIds: [1, 2, 3],
  category: "一般",
  totalQuestions: 3,
};

export const MOCK_INCORRECT_RESULTS_SESSION_1 = [
  { quizId: 1, selectedOptionIndex: 0, isCorrect: true, answeredAt: new Date("2026-01-03T00:00:30Z"), sessionId: "completed-session-1" },
  { quizId: 2, selectedOptionIndex: 0, isCorrect: false, answeredAt: new Date("2026-01-03T00:01:00Z"), sessionId: "completed-session-1" },
];

export const MOCK_INCORRECT_RESULTS_SESSION_2 = [
  { quizId: 1, selectedOptionIndex: 1, isCorrect: false, answeredAt: new Date("2026-01-02T00:00:30Z"), sessionId: "completed-session-2" },
  { quizId: 3, selectedOptionIndex: 0, isCorrect: true, answeredAt: new Date("2026-01-02T00:01:00Z"), sessionId: "completed-session-2" },
];

export const MOCK_ALL_CORRECT_RESULTS = [
  { quizId: 2, selectedOptionIndex: 1, isCorrect: true, answeredAt: new Date("2026-01-01T00:00:30Z"), sessionId: "completed-session-3" },
  { quizId: 3, selectedOptionIndex: 0, isCorrect: true, answeredAt: new Date("2026-01-01T00:01:00Z"), sessionId: "completed-session-3" },
];

export const MOCK_ALL_CORRECT_RESULTS_SESSION_4 = [
  { quizId: 1, selectedOptionIndex: 0, isCorrect: true, answeredAt: new Date("2025-12-31T00:00:30Z"), sessionId: "completed-session-4" },
  { quizId: 2, selectedOptionIndex: 1, isCorrect: true, answeredAt: new Date("2025-12-31T00:01:00Z"), sessionId: "completed-session-4" },
  { quizId: 3, selectedOptionIndex: 0, isCorrect: true, answeredAt: new Date("2025-12-31T00:01:30Z"), sessionId: "completed-session-4" },
];

export const MOCK_GENERATE_MISSING_QUIZ_RESPONSE = {
  data: {
    quizzes: [
      {
        id: "mock-quiz-2",
        question: "TypeScriptの型安全性の利点は何ですか？",
        options: ["コンパイル時エラー検出", "実行速度向上", "メモリ節約", "ネットワーク最適化"],
        correctOptionIndex: 0,
        explanation: "TypeScriptはコンパイル時に型エラーを検出できます。",
        category: "E2E",
        difficulty: "medium",
        keyword: "TypeScript",
      },
      {
        id: "mock-quiz-3",
        question: "Next.jsの特徴はどれですか？",
        options: ["SSR対応", "画像編集", "データベース", "メール送信"],
        correctOptionIndex: 0,
        explanation: "Next.jsはSSR(サーバーサイドレンダリング)に対応しています。",
        category: "E2E",
        difficulty: "medium",
        keyword: "Next.js",
      },
      {
        id: "mock-quiz-4",
        question: "Reactの仮想DOMの利点は？",
        options: ["効率的なレンダリング", "直接DOM操作", "CSS設計", "ルーティング"],
        correctOptionIndex: 0,
        explanation: "仮想DOMは変更差分のみを実DOMに適用して効率よくレンダリングします。",
        category: "E2E",
        difficulty: "medium",
        keyword: "React",
      },
      {
        id: "mock-quiz-5",
        question: "Dexie.jsは何のためのライブラリですか？",
        options: ["IndexedDB操作", "グラフ描画", "HTTP通信", "状態管理"],
        correctOptionIndex: 0,
        explanation: "Dexie.jsはIndexedDBを簡単に操作するためのラッパーライブラリです。",
        category: "E2E",
        difficulty: "medium",
        keyword: "Dexie",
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

export const MOCK_SHORT_GENERATE_QUIZ_RESPONSE = {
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
