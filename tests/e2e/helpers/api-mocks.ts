import type { Page } from "@playwright/test";
import {
  MOCK_KEYWORDS_SUMMARY_RESPONSE,
  MOCK_GENERATE_QUIZ_RESPONSE,
} from "./test-data";

export async function setupApiMocks(page: Page): Promise<void> {
  await page.route("**/api/extract-keywords-summary", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(MOCK_KEYWORDS_SUMMARY_RESPONSE),
    });
  });

  await page.route("**/api/generate-quiz", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(MOCK_GENERATE_QUIZ_RESPONSE),
    });
  });
}

