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

export async function assertApiCalled(
  page: Page,
  urlPattern: string | RegExp
): Promise<boolean> {
  let called = false;
  await page.unroute(urlPattern);
  await page.route(urlPattern, async (route) => {
    called = true;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({}),
    });
  });
  return called;
}
