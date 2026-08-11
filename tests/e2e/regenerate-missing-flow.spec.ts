import { test, expect } from "@playwright/test";
import { clearAppIndexedDb, getQuizzes, seedFile } from "./helpers/indexeddb";
import { MOCK_TEXT_FILE_CONTENT } from "./helpers/test-data";

function makeValidMockQuiz(id: string, question: string) {
  return {
    id,
    question,
    options: [
      `${question} option A`,
      `${question} option B`,
      `${question} option C`,
      `${question} option D`,
    ],
    correctOptionIndex: 0,
    explanation: `Detailed explanation for ${question}.`,
    category: "E2E",
    difficulty: "medium",
  };
}

test.describe("Regenerate missing quizzes flow", () => {
  test("does not re-add a deselected duplicate and preserves regeneration metadata", async ({
    page,
  }) => {
    await page.goto("/");
    await clearAppIndexedDb(page);

    const fileId = await seedFile(page, {
      id: 1,
      name: "test.txt",
      type: "text/plain",
      blob: new Blob([MOCK_TEXT_FILE_CONTENT], { type: "text/plain" }),
      extractedText: MOCK_TEXT_FILE_CONTENT,
      keywords: ["Test", "Mock"],
      summary: "Test summary",
      structure: "Test structure",
      uploadedAt: new Date(),
      size: MOCK_TEXT_FILE_CONTENT.length,
    });

    const initialResponse = {
      data: {
        quizzes: [
          {
            id: "initial-a",
            question: "What is the first generated question?",
            options: ["Answer A one", "Answer A two", "Answer A three", "Answer A four"],
            correctOptionIndex: 0,
            explanation: "This is the initial explanation for question A.",
            category: "E2E",
            difficulty: "medium",
          },
          {
            id: "initial-b",
            question: "What is the second generated question?",
            options: ["Answer B one", "Answer B two", "Answer B three", "Answer B four"],
            correctOptionIndex: 0,
            explanation: "This is the initial explanation for question B.",
            category: "E2E",
            difficulty: "medium",
          },
        ],
      },
      meta: {
        modelId: "initial-model",
        fallbackUsed: false,
        rejectedCount: 0,
      },
    };
    const regenerationResponse = {
      data: {
        quizzes: [
          {
            id: "regenerated-a",
            question: "What is the first generated question?",
            options: ["Answer A one", "Answer A two", "Answer A three", "Answer A four"],
            correctOptionIndex: 0,
            explanation: "This is the duplicate explanation for question A.",
            category: "E2E",
            difficulty: "medium",
          },
          {
            id: "regenerated-c",
            question: "What is the new generated question?",
            options: ["Answer C one", "Answer C two", "Answer C three", "Answer C four"],
            correctOptionIndex: 0,
            explanation: "This is the regeneration explanation for question C.",
            category: "E2E",
            difficulty: "medium",
          },
        ],
      },
      meta: {
        modelId: "fallback-model",
        fallbackUsed: true,
        rejectedCount: 0,
      },
    };

    const requestedCounts: number[] = [];
    let generateCallCount = 0;

    await page.route("**/api/generate-quiz", async (route) => {
      const body = route.request().postDataJSON() as {
        options?: { count?: number };
      };
      requestedCounts.push(body.options?.count ?? -1);
      generateCallCount++;
      const response =
        generateCallCount === 1
          ? initialResponse
          : regenerationResponse;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(response),
      });
    });

    await page.route("**/api/extract-keywords-summary", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            keywords: ["Test", "Mock"],
            summary: "Test summary",
            structure: "Test structure",
          },
          meta: { modelId: "e2e-mock", fallbackUsed: false, elapsedMs: 1 },
        }),
      });
    });

    await page.goto(`/quizzes/create?fileId=${fileId}`);
    await page.waitForLoadState("networkidle");

    // Set count to 3 so the regeneration shortage is one quiz.
    await page.getByRole("combobox", { name: "生成数" }).click();
    await page.getByRole("option", { name: "3問" }).click();

    // First generation returns A and B.
    await page.getByTestId("generate-quiz-button").click();
    await page.waitForLoadState("networkidle");

    await expect(page.getByText("クイズ不足")).toBeVisible();
    await expect(page.getByText("不足分だけ追加生成")).toBeVisible();

    // Remove A from the save list before regeneration.
    await page.getByRole("checkbox").first().uncheck();

    // The second response contains duplicate A and new C.
    await page.getByRole("button", { name: "不足分だけ追加生成" }).click();
    await page.waitForLoadState("networkidle");

    // After regeneration, A is deduplicated and C is added.
    await expect(page.getByText(/生成されたクイズ \(3問/)).toBeVisible();
    await expect.poll(() => requestedCounts).toEqual([3, 1]);

    // Save quizzes
    await page.getByTestId("save-generated-quizzes-button").click();
    await page.waitForLoadState("networkidle");

    const savedQuizzes = await getQuizzes(page);
    expect(savedQuizzes.map((quiz) => quiz.question)).toEqual([
      "What is the second generated question?",
      "What is the new generated question?",
    ]);
    expect(savedQuizzes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          question: "What is the second generated question?",
          generationModel: "initial-model",
          fallbackUsed: false,
        }),
        expect.objectContaining({
          question: "What is the new generated question?",
          generationModel: "fallback-model",
          fallbackUsed: true,
        }),
      ])
    );
  });

  test("limits over-generated regeneration results to the shortage and saved count", async ({
    page,
  }) => {
    await page.goto("/");
    await clearAppIndexedDb(page);

    const fileId = await seedFile(page, {
      name: "regeneration-overflow.txt",
      type: "text/plain",
      blob: new Blob([MOCK_TEXT_FILE_CONTENT], { type: "text/plain" }),
      extractedText: MOCK_TEXT_FILE_CONTENT,
      keywords: ["Test"],
      summary: "Test summary",
      structure: "Test structure",
      uploadedAt: new Date(),
      size: MOCK_TEXT_FILE_CONTENT.length,
    });
    const initialResponse = {
      data: {
        quizzes: [
          makeValidMockQuiz("regen-overflow-a", "regeneration base question A"),
          makeValidMockQuiz("regen-overflow-b", "regeneration base question B"),
          makeValidMockQuiz("regen-overflow-c", "regeneration base question C"),
          makeValidMockQuiz("regen-overflow-d", "regeneration base question D"),
        ],
      },
      meta: {
        modelId: "initial-overflow-model",
        fallbackUsed: false,
        rejectedCount: 0,
      },
    };
    const regenerationResponse = {
      data: {
        quizzes: [
          makeValidMockQuiz("regen-overflow-e", "overflow question E"),
          makeValidMockQuiz("regen-overflow-f", "overflow question F"),
        ],
      },
      meta: {
        modelId: "regeneration-overflow-model",
        fallbackUsed: true,
        rejectedCount: 0,
      },
    };
    const requestedCounts: number[] = [];
    let generateCallCount = 0;

    await page.route("**/api/generate-quiz", async (route) => {
      const body = route.request().postDataJSON() as {
        options?: { count?: number };
      };
      requestedCounts.push(body.options?.count ?? -1);
      generateCallCount++;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          generateCallCount === 1 ? initialResponse : regenerationResponse
        ),
      });
    });

    await page.goto(`/quizzes/create?fileId=${fileId}`);
    await page.getByTestId("generate-quiz-button").click();
    await expect(page.getByText(/生成されたクイズ \(4問/)).toBeVisible();
    await expect(page.getByText("不足分だけ追加生成")).toBeVisible();

    await page.getByRole("button", { name: /不足分だけ追加生成/ }).click();
    await expect(page.getByText(/生成されたクイズ \(5問/)).toBeVisible();
    await expect.poll(() => requestedCounts).toEqual([5, 1]);

    await page.getByTestId("save-generated-quizzes-button").click();
    await expect(page).toHaveURL(/\/quizzes/);

    const savedQuizzes = await getQuizzes(page);
    expect(savedQuizzes).toHaveLength(5);
    expect(
      savedQuizzes.some((quiz) => quiz.question === "overflow question E")
    ).toBe(true);
    expect(
      savedQuizzes.some((quiz) => quiz.question === "overflow question F")
    ).toBe(false);
  });

  test("limits over-generated initial results to the requested count", async ({
    page,
  }) => {
    await page.goto("/");
    await clearAppIndexedDb(page);

    const fileId = await seedFile(page, {
      name: "initial-overflow.txt",
      type: "text/plain",
      blob: new Blob([MOCK_TEXT_FILE_CONTENT], { type: "text/plain" }),
      extractedText: MOCK_TEXT_FILE_CONTENT,
      keywords: ["Test"],
      summary: "Test summary",
      structure: "Test structure",
      uploadedAt: new Date(),
      size: MOCK_TEXT_FILE_CONTENT.length,
    });
    const requestedCounts: number[] = [];

    await page.route("**/api/generate-quiz", async (route) => {
      const body = route.request().postDataJSON() as {
        options?: { count?: number };
      };
      requestedCounts.push(body.options?.count ?? -1);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            quizzes: [
              makeValidMockQuiz("initial-overflow-a", "initial overflow question A"),
              makeValidMockQuiz("initial-overflow-b", "initial overflow question B"),
              makeValidMockQuiz("initial-overflow-c", "initial overflow question C"),
              makeValidMockQuiz("initial-overflow-d", "initial overflow question D"),
            ],
          },
          meta: {
            modelId: "initial-count-model",
            fallbackUsed: false,
            rejectedCount: 0,
          },
        }),
      });
    });

    await page.goto(`/quizzes/create?fileId=${fileId}`);
    await page.getByRole("combobox", { name: "生成数" }).click();
    await page.getByRole("option", { name: "3問" }).click();
    await page.getByTestId("generate-quiz-button").click();

    await expect(page.getByText(/生成されたクイズ \(3問/)).toBeVisible();
    await expect.poll(() => requestedCounts).toEqual([3]);

    await page.getByTestId("save-generated-quizzes-button").click();
    await expect(page).toHaveURL(/\/quizzes/);

    const savedQuizzes = await getQuizzes(page);
    expect(savedQuizzes).toHaveLength(3);
    expect(
      savedQuizzes.some((quiz) => quiz.question === "initial overflow question D")
    ).toBe(false);
  });

  test("preserves per-file metadata during multi-file regeneration", async ({
    page,
  }) => {
    await page.goto("/");
    await clearAppIndexedDb(page);

    const fileAId = await seedFile(page, {
      name: "multi-file-a.txt",
      type: "text/plain",
      blob: new Blob([MOCK_TEXT_FILE_CONTENT], { type: "text/plain" }),
      extractedText: MOCK_TEXT_FILE_CONTENT,
      keywords: ["A"],
      summary: "Summary A",
      structure: "Structure A",
      uploadedAt: new Date(),
      size: MOCK_TEXT_FILE_CONTENT.length,
    });
    const fileBId = await seedFile(page, {
      name: "multi-file-b.txt",
      type: "text/plain",
      blob: new Blob([MOCK_TEXT_FILE_CONTENT], { type: "text/plain" }),
      extractedText: MOCK_TEXT_FILE_CONTENT,
      keywords: ["B"],
      summary: "Summary B",
      structure: "Structure B",
      uploadedAt: new Date(),
      size: MOCK_TEXT_FILE_CONTENT.length,
    });
    const responses = [
      {
        data: {
          quizzes: [makeValidMockQuiz("multi-a-initial", "multi A initial question")],
        },
        meta: {
          modelId: "initial-model-a",
          fallbackUsed: false,
          rejectedCount: 0,
        },
      },
      {
        data: {
          quizzes: [makeValidMockQuiz("multi-b-initial", "multi B initial question")],
        },
        meta: {
          modelId: "initial-model-b",
          fallbackUsed: false,
          rejectedCount: 0,
        },
      },
      {
        data: {
          quizzes: [
            makeValidMockQuiz("multi-a-initial-duplicate", "multi A initial question"),
            makeValidMockQuiz("multi-a-regen-1", "multi A regeneration question 1"),
            makeValidMockQuiz("multi-a-regen-2", "multi A regeneration question 2"),
          ],
        },
        meta: {
          modelId: "regen-model-a",
          fallbackUsed: false,
          rejectedCount: 0,
        },
      },
      {
        data: {
          quizzes: [makeValidMockQuiz("multi-b-regen", "multi B regeneration question")],
        },
        meta: {
          modelId: "regen-model-b",
          fallbackUsed: true,
          rejectedCount: 0,
        },
      },
    ];
    const requestedCounts: number[] = [];
    let generateCallCount = 0;

    await page.route("**/api/generate-quiz", async (route) => {
      const body = route.request().postDataJSON() as {
        options?: { count?: number };
      };
      requestedCounts.push(body.options?.count ?? -1);
      const response = responses[generateCallCount];
      generateCallCount++;
      if (!response) {
        throw new Error(`Unexpected generate-quiz call: ${generateCallCount}`);
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(response),
      });
    });

    await page.goto(
      `/quizzes/create-multi?fileId=${fileAId}&fileId=${fileBId}`
    );
    await page.getByRole("button", { name: "クイズを自動生成" }).click();
    await expect(page.getByText(/生成されたクイズ \(2問/)).toBeVisible();
    await expect(page.getByText("不足分だけ追加生成")).toBeVisible();

    await page.getByRole("button", { name: /不足分だけ追加生成/ }).click();
    await expect(page.getByText(/生成されたクイズ \(5問/)).toBeVisible();
    await expect.poll(() => requestedCounts).toEqual([3, 2, 2, 1]);

    await page.getByTestId("save-generated-quizzes-button").click();
    await expect(page).toHaveURL(/\/quizzes/);

    const savedQuizzes = await getQuizzes(page);
    expect(savedQuizzes).toHaveLength(5);

    const fileAQuizzes = savedQuizzes.filter(
      (quiz) => quiz.sourceFileName === "multi-file-a.txt"
    );
    const fileBQuizzes = savedQuizzes.filter(
      (quiz) => quiz.sourceFileName === "multi-file-b.txt"
    );
    expect(fileAQuizzes).toHaveLength(3);
    expect(fileBQuizzes).toHaveLength(2);
    expect(fileAQuizzes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          question: "multi A initial question",
          generationModel: "initial-model-a",
          fallbackUsed: false,
        }),
        expect.objectContaining({
          question: "multi A regeneration question 1",
          generationModel: "regen-model-a",
          fallbackUsed: false,
        }),
        expect.objectContaining({
          question: "multi A regeneration question 2",
          generationModel: "regen-model-a",
          fallbackUsed: false,
        }),
      ])
    );
    expect(fileBQuizzes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          question: "multi B initial question",
          generationModel: "initial-model-b",
          fallbackUsed: false,
        }),
        expect.objectContaining({
          question: "multi B regeneration question",
          generationModel: "regen-model-b",
          fallbackUsed: true,
        }),
      ])
    );
  });

  test("uses the current requested count after changing generation options", async ({ page }) => {
    await page.goto("/");
    await clearAppIndexedDb(page);

    const fileId = await seedFile(page, {
      id: 3,
      name: "count-change.txt",
      type: "text/plain",
      blob: new Blob([MOCK_TEXT_FILE_CONTENT], { type: "text/plain" }),
      extractedText: MOCK_TEXT_FILE_CONTENT,
      keywords: ["Test"],
      summary: "Test summary",
      structure: "Test structure",
      uploadedAt: new Date(),
      size: MOCK_TEXT_FILE_CONTENT.length,
    });
    const requestedCounts: number[] = [];

    await page.route("**/api/generate-quiz", async (route) => {
      const body = route.request().postDataJSON() as {
        options?: { count?: number };
      };
      requestedCounts.push(body.options?.count ?? -1);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            quizzes: [
              {
                id: `count-change-${requestedCounts.length}`,
                question: `Question returned for call ${requestedCounts.length}`,
                options: ["Option one", "Option two", "Option three", "Option four"],
                correctOptionIndex: 0,
                explanation: "A sufficiently detailed explanation for this test.",
                category: "E2E",
                difficulty: "medium",
              },
              ...(requestedCounts.length === 1
                ? [
                    {
                      id: "count-change-second",
                      question: "Second question returned for the initial call",
                      options: ["Choice one", "Choice two", "Choice three", "Choice four"],
                      correctOptionIndex: 0,
                      explanation: "Another sufficiently detailed explanation for this test.",
                      category: "E2E",
                      difficulty: "medium",
                    },
                  ]
                : []),
            ],
          },
          meta: { modelId: "count-test-model", fallbackUsed: false, rejectedCount: 0 },
        }),
      });
    });
    await page.route("**/api/extract-keywords-summary", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: { keywords: ["Test"], summary: "Test", structure: "Test" },
          meta: { modelId: "e2e-mock", fallbackUsed: false, elapsedMs: 1 },
        }),
      });
    });

    await page.goto(`/quizzes/create?fileId=${fileId}`);
    await page.waitForLoadState("networkidle");

    await page.getByTestId("generate-quiz-button").click();
    await expect(page.getByText("不足分だけ追加生成")).toBeVisible();

    await page.getByRole("tab", { name: "生成オプション" }).click();
    await page.getByRole("combobox", { name: "生成数" }).click();
    await page.getByRole("option", { name: "10問" }).click();
    await page.getByRole("tab", { name: "クイズ確認・編集" }).click();

    await page.getByRole("button", { name: /不足分だけ追加生成/ }).click();
    await expect.poll(() => requestedCounts).toEqual([5, 8]);
  });

  test("resets edit mode when a new full generation starts", async ({ page }) => {
    await page.goto("/");
    await clearAppIndexedDb(page);

    const fileId = await seedFile(page, {
      id: 4,
      name: "edit-reset.txt",
      type: "text/plain",
      blob: new Blob([MOCK_TEXT_FILE_CONTENT], { type: "text/plain" }),
      extractedText: MOCK_TEXT_FILE_CONTENT,
      keywords: ["Test"],
      summary: "Test summary",
      structure: "Test structure",
      uploadedAt: new Date(),
      size: MOCK_TEXT_FILE_CONTENT.length,
    });
    let generateCallCount = 0;

    await page.route("**/api/generate-quiz", async (route) => {
      generateCallCount++;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            quizzes: [
              {
                id: `edit-reset-${generateCallCount}`,
                question: `Question from generation ${generateCallCount}`,
                options: ["Option one", "Option two", "Option three", "Option four"],
                correctOptionIndex: 0,
                explanation: "A sufficiently detailed explanation for this test.",
                category: "E2E",
                difficulty: "medium",
              },
            ],
          },
          meta: { modelId: "edit-reset-model", fallbackUsed: false, rejectedCount: 0 },
        }),
      });
    });
    await page.route("**/api/extract-keywords-summary", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: { keywords: ["Test"], summary: "Test", structure: "Test" },
          meta: { modelId: "e2e-mock", fallbackUsed: false, elapsedMs: 1 },
        }),
      });
    });

    await page.goto(`/quizzes/create?fileId=${fileId}`);
    await page.waitForLoadState("networkidle");
    await page.getByTestId("generate-quiz-button").click();
    await expect(page.getByText("生成されたクイズ")).toBeVisible();

    await page.getByRole("button", { name: "編集" }).first().click();
    await expect(page.getByText("クイズ編集")).toBeVisible();
    await page.getByRole("tab", { name: "生成オプション" }).click();
    await page.getByTestId("generate-quiz-button").click();

    await expect(page.getByText("生成されたクイズ")).toBeVisible();
    await expect(page.getByText("クイズ編集")).not.toBeVisible();
  });

  test("shows max attempts reached after second regeneration", async ({ page }) => {
    await page.goto("/");
    await clearAppIndexedDb(page);

    // Simulate 2 regenerations without reaching the target.
    // The third call returns duplicates so the regeneration attempt is counted.
    const twoQuizResponse = {
      data: {
        quizzes: [
          {
            id: "mock-quiz-a",
            question: "What is the answer to question A?",
            options: ["選択肢1", "選択肢2", "選択肢3", "選択肢4"],
            correctOptionIndex: 0,
            explanation: "This is a detailed explanation for question A.",
            category: "E2E",
            difficulty: "medium",
            keyword: "KeywordA",
          },
          {
            id: "mock-quiz-b",
            question: "What is the answer to question B?",
            options: ["選択肢1", "選択肢2", "選択肢3", "選択肢4"],
            correctOptionIndex: 0,
            explanation: "This is a detailed explanation for question B.",
            category: "E2E",
            difficulty: "medium",
            keyword: "KeywordB",
          },
        ],
      },
      meta: { modelId: "e2e-mock-model", fallbackUsed: false, rejectedCount: 0, elapsedMs: 1 },
    };
    const additionalQuizResponse = {
      ...twoQuizResponse,
      data: {
        quizzes: [
          {
            ...twoQuizResponse.data.quizzes[0],
            id: "mock-quiz-c",
            question: "What is the answer to question C?",
            explanation: "This is a detailed explanation for question C.",
          },
          {
            ...twoQuizResponse.data.quizzes[1],
            id: "mock-quiz-d",
            question: "What is the answer to question D?",
            explanation: "This is a detailed explanation for question D.",
          },
        ],
      },
    };

    let callCount = 0;
    await page.route("**/api/generate-quiz", async (route) => {
      callCount++;
      const response =
        callCount === 1
          ? twoQuizResponse
          : callCount === 2
            ? additionalQuizResponse
            : twoQuizResponse;
      const body = JSON.stringify(response);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body,
      });
    });

    await page.route("**/api/extract-keywords-summary", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: { keywords: ["Test"], summary: "Test", structure: "Test" },
          meta: { modelId: "e2e-mock", fallbackUsed: false, elapsedMs: 1 },
        }),
      });
    });

    const fileId = await seedFile(page, {
      id: 2,
      name: "target.txt",
      type: "text/plain",
      blob: new Blob([MOCK_TEXT_FILE_CONTENT], { type: "text/plain" }),
      extractedText: MOCK_TEXT_FILE_CONTENT,
      keywords: ["Test"],
      summary: "Test summary",
      structure: "Test structure",
      uploadedAt: new Date(),
      size: MOCK_TEXT_FILE_CONTENT.length,
    });

    await page.goto(`/quizzes/create?fileId=${fileId}`);
    await page.waitForLoadState("networkidle");

    await page.getByRole("combobox", { name: "生成数" }).click();
    await page.getByRole("option", { name: "5問" }).click();

    // First generation: 2 quizzes (shortage 3)
    await page.getByTestId("generate-quiz-button").click();
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("不足分だけ追加生成")).toBeVisible();

    // Second regeneration: 2 more quizzes (shortage 1, total 4)
    await page.getByRole("button", { name: "不足分だけ追加生成" }).click();
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("不足分だけ追加生成")).toBeVisible();

    // Third regeneration should be blocked: max attempts
    await page.getByRole("button", { name: "不足分だけ追加生成" }).click();
    await page.waitForLoadState("networkidle");

    await expect(
      page.getByText(/追加生成は2回まで実行しました/).first()
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "不足分だけ追加生成" })).not.toBeVisible();

    // Save should still work with the 4 quizzes we have
    await page.getByTestId("save-generated-quizzes-button").click();
    await page.waitForLoadState("networkidle");
    await expect(page).toHaveURL(/\/quizzes/);
    await expect.poll(async () => (await getQuizzes(page)).length).toBe(4);
  });
});
