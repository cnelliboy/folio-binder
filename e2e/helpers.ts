import { expect, type Page } from "@playwright/test";

// 1×1 transparent PNG so card pictures "load" without the internet
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");

/** Every price is $10 on TCGdex; pictures are a blank PNG; nothing leaves the machine. */
export async function offlineServices(page: Page, opts: { price?: (tcgdexId: string) => number | null } = {}) {
  await page.route(/^https:\/\/(images\.pokemontcg\.io|images\.scrydex\.com|assets\.tcgdex\.net)\//, (r) =>
    r.fulfill({ status: 200, contentType: "image/png", body: PNG }),
  );
  await page.route(/^https:\/\/api\.pokemontcg\.io\//, (r) => r.fulfill({ status: 429 }));
  await page.route(/^https:\/\/api\.tcgdex\.net\/v2\/en\/cards\//, (r) => {
    const id = decodeURIComponent(r.request().url().split("/").pop()!);
    const usd = opts.price ? opts.price(id) : 10;
    if (usd === null) return r.fulfill({ status: 404, body: "" });
    return r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ id, pricing: { tcgplayer: { holofoil: { marketPrice: usd }, normal: { marketPrice: usd } } } }),
    });
  });
}

export async function openApp(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByRole("complementary", { name: "Card library" })).toBeVisible({ timeout: 20_000 });
  return errors;
}

export const filledPockets = (page: Page) => page.getByRole("button", { name: /, page \d+ pocket \d+\. Click to pick up/ });
export const binderSummary = (page: Page) => page.locator(".binder-workspace").getByText(/\d+ cards? · \d+ pages/);
