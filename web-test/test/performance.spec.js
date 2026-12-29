// @ts-check
"use strict";

const { test, expect } = require("@playwright/test");

test("benchmark tests", async ({ page }) => {
  await page.goto("/development/benchmark.html");

  // Expect a title "to contain" a substring.
  await expect(page).toHaveTitle("Benchmark » Peggy – Parser Generator for JavaScript");
  await page.getByRole("button", { name: "Run" }).click();
  await expect(page.getByRole("cell", { name: "Total", exact: true })).toBeVisible();
});

test("can retry after a benchmark input fails to load", async ({ page }) => {
  await page.route("**/benchmark/json/example1.json", route => route.fulfill({
    status: 404,
  }), { times: 1 });
  await page.goto("/development/benchmark.html");
  const run = page.getByRole("button", { name: "Run" });
  await run.click();
  await expect(page.getByRole("alert")).toContainText("example1.json (HTTP 404)");
  await run.click();
  await expect(page.getByRole("cell", { name: "Total", exact: true })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});
