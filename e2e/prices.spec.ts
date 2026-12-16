import { expect, test } from "@playwright/test";
import { openApp } from "./helpers";

// Some networks, blockers and preview windows refuse the price services outright.
// folio then shows the prices it ships with instead of "prices offline".
test("shows shipped prices when the price services are blocked", async ({ page }) => {
  await page.route(/^https:\/\/(api\.pokemontcg\.io|api\.tcgdex\.net)\//, (r) => r.abort("blockedbyclient"));
  await page.route(/^https:\/\/(images\.pokemontcg\.io|images\.scrydex\.com|assets\.tcgdex\.net|wsrv\.nl)\//, (r) => r.abort());
  const errors = await openApp(page);
  const value = page.locator(".hero-value");
  await expect(value).toHaveText(/^\$[\d,]+\.\d\d$/, { timeout: 15_000 });
  expect(Number((await value.innerText()).replace(/[$,]/g, ""))).toBeGreaterThan(0);
  await expect(page.locator(".hero-sub").getByText(/prices from /)).toBeVisible();
  await expect(page.getByText(/prices offline/i)).toHaveCount(0);
  expect(errors).toEqual([]);
});
