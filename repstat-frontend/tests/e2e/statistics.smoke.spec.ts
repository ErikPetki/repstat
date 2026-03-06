import { expect, Page, test } from "@playwright/test";

async function registerAndOpenStatistics(page: Page) {
  const apiBase = "http://127.0.0.1:8010";
  const email = "stats-e2e@example.com";
  const password = "TestPass123!";

  let loginRes = await page.request.post(`${apiBase}/auth/login`, {
    form: { username: email, password },
    failOnStatusCode: false,
  });

  if (!loginRes.ok()) {
    const registerRes = await page.request.post(`${apiBase}/auth/register`, {
      data: { email, password },
      failOnStatusCode: false,
    });

    if (!registerRes.ok() && registerRes.status() !== 400) {
      throw new Error(`Register failed: ${registerRes.status()} ${await registerRes.text()}`);
    }

    loginRes = await page.request.post(`${apiBase}/auth/login`, {
      form: { username: email, password },
      failOnStatusCode: false,
    });
  }

  if (!loginRes.ok()) {
    throw new Error(`Login failed: ${loginRes.status()} ${await loginRes.text()}`);
  }

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
  await page.goto("/statistics");
  await expect(page.getByRole("heading", { name: "PR összefoglaló" })).toBeVisible();
}

test.describe("Statistics Smoke E2E", () => {
  test("oldal betölt és fő szekciók megjelennek", async ({ page }) => {
    await registerAndOpenStatistics(page);

    await expect(page.getByRole("heading", { name: "PR összefoglaló" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Trendek (becsült 1RM)" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "1RM idősor" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Heti volumen" })).toBeVisible();
  });

  test("filter váltás új analytics lekérést indít", async ({ page }) => {
    await registerAndOpenStatistics(page);

    const respPromise = page.waitForResponse((resp) => {
      return resp.url().includes("/analytics/pr") && resp.url().includes("days=7");
    });
    await page.getByRole("button", { name: "7 nap" }).click();
    await respPromise;
  });

  test("empty state megjelenik ha az analytics endpointok üresek", async ({ page }) => {
    await page.route("**/analytics/pr**", async (route) => {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [] }) });
    });
    await page.route("**/analytics/trend**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ days: 30, next_cursor: null, next_cursor_token: null, items: [] }),
      });
    });
    await page.route("**/analytics/1rm**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ days: 30, next_cursor: null, next_cursor_token: null, items: [] }),
      });
    });
    await page.route("**/analytics/weekly-volume**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          weekly_volume_per_exercise: [],
          weekly_volume_per_muscle_group: [],
        }),
      });
    });

    await registerAndOpenStatistics(page);
    await expect(page.getByText("Nincs adat a kiválasztott időszakban.").first()).toBeVisible();
    await expect(page.getByText("Nincs heti volumen adat.")).toBeVisible();
  });

  test("load more működik trend és 1rm résznél", async ({ page }) => {
    await registerAndOpenStatistics(page);

    const trendLoadMore = page.getByRole("button", { name: "További trendek betöltése" });
    if (await trendLoadMore.isVisible()) {
      const trendResp = page.waitForResponse((resp) => resp.url().includes("/analytics/trend") && resp.url().includes("cursor_token="));
      await trendLoadMore.click();
      await trendResp;
    }

    const oneRmLoadMore = page.getByRole("button", { name: "További 1RM sorok betöltése" });
    if (await oneRmLoadMore.isVisible()) {
      const oneRmResp = page.waitForResponse((resp) => resp.url().includes("/analytics/1rm") && resp.url().includes("cursor_token="));
      await oneRmLoadMore.click();
      await oneRmResp;
    }
  });

  test("hiba esetén retry UX működik", async ({ page }) => {
    let shouldFail = true;
    await page.route("**/analytics/pr**", async (route) => {
      if (shouldFail) {
        shouldFail = false;
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ detail: "Simulated failure" }),
        });
        return;
      }
      await route.continue();
    });

    await registerAndOpenStatistics(page);
    await expect(page.getByText("Nem sikerült betölteni a statisztikai adatokat.").first()).toBeVisible();

    await page.getByRole("button", { name: "Újrapróbálás" }).first().click();
    await expect(page.getByText("Nem sikerült betölteni a statisztikai adatokat.")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "PR összefoglaló" })).toBeVisible();
  });
});
