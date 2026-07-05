import { test, expect } from "@playwright/test";
import { clearAppIndexedDb, seedFile } from "./helpers/indexeddb";
import {
  MOCK_SHORT_GENERATE_QUIZ_RESPONSE,
  MOCK_GENERATE_MISSING_QUIZ_RESPONSE,
  MOCK_TEXT_FILE_CONTENT,
} from "./helpers/test-data";

test.describe("Regenerate missing quizzes flow", () => {
  test("generates, shows shortage, regenerates missing quizzes to reach target, and saves", async ({
    page,
  }) => {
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

    // Counter to control which mock response to use: first call returns 1 quiz, second returns 4 more
    let generateCallCount = 0;

    await page.route("**/api/generate-quiz", async (route) => {
      generateCallCount++;
      const response =
        generateCallCount === 1
          ? MOCK_SHORT_GENERATE_QUIZ_RESPONSE
          : MOCK_GENERATE_MISSING_QUIZ_RESPONSE;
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

    // Set count to 5
    await page.getByRole("combobox").filter({ hasText: "生成数を選択" }).click();
    await page.getByRole("option", { name: "5問" }).click();

    // First generation: only 1 quiz returned, shortage of 4
    await page.getByTestId("generate-quiz-button").click();
    await page.waitForLoadState("networkidle");

    await expect(page.getByText("クイズ不足")).toBeVisible();
    await expect(page.getByText("不足分だけ追加生成")).toBeVisible();

    // Click the add-generation button (second API call returns 4 quizzes)
    await page.getByRole("button", { name: "不足分だけ追加生成" }).click();
    await page.waitForLoadState("networkidle");

    // After regeneration, shortage should be resolved
    await expect(page.getByText(/^5問/)).toBeVisible();
    await expect(page.getByText("クイズ不足")).not.toBeVisible();

    // Save quizzes
    await page.getByRole("button", { name: "全て保存" }).click();
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("クイズを保存しました")).toBeVisible();
  });

  test("shows max attempts reached after second regeneration", async ({ page }) => {
    await clearAppIndexedDb(page);

    // We need to seed a file and simulate 2 regenerations without reaching the target
    // First generation: returns 2 quizzes (target 5, shortage 3)
    // Second generation: fails with error/empty
    // Third attempt: should show max attempts message

    const emptyResponse = {
      data: { quizzes: [] },
      meta: { modelId: "e2e-mock-model", fallbackUsed: false, rejectedCount: 0, elapsedMs: 1 },
    };

    const twoQuizResponse = {
      data: {
        quizzes: [
          {
            id: "mock-quiz-a",
            question: "質問A",
            options: ["選択肢1", "選択肢2", "選択肢3", "選択肢4"],
            correctOptionIndex: 0,
            explanation: "解説A",
            category: "E2E",
            difficulty: "medium",
            keyword: "KeywordA",
          },
          {
            id: "mock-quiz-b",
            question: "質問B",
            options: ["選択肢1", "選択肢2", "選択肢3", "選択肢4"],
            correctOptionIndex: 0,
            explanation: "解説B",
            category: "E2E",
            difficulty: "medium",
            keyword: "KeywordB",
          },
        ],
      },
      meta: { modelId: "e2e-mock-model", fallbackUsed: false, rejectedCount: 0, elapsedMs: 1 },
    };

    let callCount = 0;

    await page.route("**/api/generate-quiz", async (route) => {
      callCount++;
      const body =
        callCount <= 2 ? JSON.stringify(twoQuizResponse) : JSON.stringify(emptyResponse);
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

    await page.getByRole("combobox").filter({ hasText: "生成数を選択" }).click();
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

    await expect(page.getByText(/追加生成は2回まで実行しました/)).toBeVisible();
    await expect(page.getByRole("button", { name: "不足分だけ追加生成" })).not.toBeVisible();

    // Save should still work with the 4 quizzes we have
    await page.getByRole("button", { name: "保存可能な4問で保存" }).click();
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("クイズを保存しました")).toBeVisible();
  });
});
