import { test, expect } from "@playwright/test";
import { clearAppIndexedDb, seedQuizzes, seedSessions, seedResults } from "./helpers/indexeddb";
import {
  MOCK_QUIZZES,
  MOCK_COMPLETED_SESSION_1,
  MOCK_COMPLETED_SESSION_2,
  MOCK_COMPLETED_SESSION_3,
  MOCK_COMPLETED_SESSION_4,
  MOCK_INCORRECT_RESULTS_SESSION_1,
  MOCK_INCORRECT_RESULTS_SESSION_2,
  MOCK_ALL_CORRECT_RESULTS,
  MOCK_ALL_CORRECT_RESULTS_SESSION_4,
} from "./helpers/test-data";

test.describe("Review mode flow", () => {
  test("shows weakness review card with incorrect quiz count", async ({ page }) => {
    await page.goto("/");
    await clearAppIndexedDb(page);
    await seedQuizzes(page, MOCK_QUIZZES);
    await seedSessions(page, [
      MOCK_COMPLETED_SESSION_1,
      MOCK_COMPLETED_SESSION_2,
      MOCK_COMPLETED_SESSION_3,
    ]);
    await seedResults(page, [
      ...MOCK_INCORRECT_RESULTS_SESSION_1,
      ...MOCK_INCORRECT_RESULTS_SESSION_2,
      ...MOCK_ALL_CORRECT_RESULTS,
    ]);

    await page.goto("/play");
    await page.waitForLoadState("networkidle");

    await expect(page.getByText("弱点復習", { exact: true })).toBeVisible();
    await expect(page.getByText("復習対象問題数")).toBeVisible();
    await expect(page.getByText("弱点復習を開始")).toBeVisible();

    // Click review button and verify navigation
    await page.getByRole("button", { name: "弱点復習を開始" }).click();
    await expect(page).toHaveURL(/\/play\/session\?sessionId=/);
  });

  test("shows disabled button when no incorrect quizzes exist", async ({ page }) => {
    await page.goto("/");
    await clearAppIndexedDb(page);
    await seedQuizzes(page, MOCK_QUIZZES);
    await seedSessions(page, [MOCK_COMPLETED_SESSION_3]);
    await seedResults(page, MOCK_ALL_CORRECT_RESULTS);

    await page.goto("/play");
    await page.waitForLoadState("networkidle");

    await expect(page.getByText("直近3回の完了セッションに不正解問題はありません")).toBeVisible();

    const disabledButton = page.getByRole("button", { name: "復習対象がありません" });
    await expect(disabledButton).toBeVisible();
    await expect(disabledButton).toBeDisabled();
  });

  test("starts review session from results page retry incorrect button", async ({ page }) => {
    await page.goto("/");
    await clearAppIndexedDb(page);
    await seedQuizzes(page, MOCK_QUIZZES);
    await seedSessions(page, [MOCK_COMPLETED_SESSION_2]);
    await seedResults(page, MOCK_INCORRECT_RESULTS_SESSION_2);

    await page.goto("/results?sessionId=completed-session-2");
    await page.waitForLoadState("networkidle");

    const retryButton = page.getByRole("button", { name: "間違えた問題だけ再挑戦" });
    await expect(retryButton).toBeVisible();
    await retryButton.click();
    await expect(page).toHaveURL(/\/play\/session\?sessionId=/);
  });

  test("hides retry incorrect button when all correct", async ({ page }) => {
    await page.goto("/");
    await clearAppIndexedDb(page);
    await seedQuizzes(page, MOCK_QUIZZES);
    await seedSessions(page, [MOCK_COMPLETED_SESSION_3]);
    await seedResults(page, MOCK_ALL_CORRECT_RESULTS);

    await page.goto("/results?sessionId=completed-session-3");
    await page.waitForLoadState("networkidle");

    await expect(page.getByText("間違えた問題だけ再挑戦")).not.toBeVisible();
  });

  test("clears weakness review targets after deleting all history", async ({ page }) => {
    await page.goto("/");
    await clearAppIndexedDb(page);
    await seedQuizzes(page, MOCK_QUIZZES);
    await seedSessions(page, [MOCK_COMPLETED_SESSION_2]);
    await seedResults(page, MOCK_INCORRECT_RESULTS_SESSION_2);

    await page.goto("/play");
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("button", { name: "弱点復習を開始" })).toBeVisible();

    await page.getByRole("button", { name: "履歴を削除" }).click();
    await expect(page.getByRole("heading", { name: "すべての履歴を削除" })).toBeVisible();
    await page.getByRole("button", { name: "すべて削除" }).click();

    await expect(
      page.getByText("直近3回の完了セッションに不正解問題はありません")
    ).toBeVisible();
    const reviewButton = page.getByRole("button", { name: "復習対象がありません" });
    await expect(reviewButton).toBeVisible();
    await expect(reviewButton).toBeDisabled();
  });
});
