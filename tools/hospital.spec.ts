import { test, expect } from "@playwright/test";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";

const axe = createRequire(process.cwd() + "/package.json").resolve(
  "axe-core/axe.min.js",
);
const sizes = [
  [360, 800],
  [390, 844],
  [768, 1024],
  [1280, 900],
  [1440, 900],
  [1920, 1080],
  [320, 760],
];
test("walkthrough requires opt-in and serves no portal or session endpoints", async ({
  request,
  context,
  page,
}) => {
  const disabled = spawnSync(process.execPath, ["tools/hospital-preview.mjs"], {
    env: { ...process.env, OCAIS_HOSPITAL_PREVIEW: "" },
    encoding: "utf8",
    timeout: 8000,
  });
  expect(disabled.status).toBe(1);
  expect(disabled.stderr).toContain("OCAIS_HOSPITAL_PREVIEW");
  for (const path of [
    "/dashboard?role=admin",
    "/api/auth",
    "/api/live",
    "/login",
    "/",
    "/src/app/workspace.tsx",
  ]) {
    expect((await request.get(path)).status()).toBe(404);
  }
  expect((await request.post("/preview")).status()).toBe(404);
  expect(
    (
      await request.get("/preview", {
        headers: {
          Host: "other.invalid",
          "X-Forwarded-Host": "127.0.0.1:4318",
        },
      })
    ).status(),
  ).toBe(404);
  await page.goto("/preview?role=doctor#staff");
  await expect(page.locator("h1")).toHaveText("Doctor dashboard");
  await expect(
    page.locator('a[href="#staff"],a[href="#collections"]'),
  ).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".consult")).toContainText("042");
  expect(await context.cookies()).toEqual([]);
});
test("sample switches reset scope, history and separately granted fee presentation", async ({
  page,
  context,
}) => {
  await page.goto("/preview?role=receptionist");
  const site = page.getByLabel("Sample facility"),
    identity = page.getByLabel("Sample identity");
  await expect(page.locator(".metrics dd")).toHaveText([
    "42",
    "8",
    "6",
    "2 / 3",
  ]);
  await expect(page.locator(".fees")).toContainText("₹40");
  await page.locator('nav a[href="#collections"]').click();
  await expect(page.locator("h1")).toHaveText("My collections");
  await expect(page.locator("main")).toContainText("₹40");
  await site.selectOption("b");
  await expect(page.locator("h1")).toHaveText("Reception dashboard");
  await expect(page.locator("main")).not.toContainText("Dr A");
  await expect(page.locator(".fees,a[href='#collections']")).toHaveCount(0);
  await expect(page.locator(".metrics dd")).toHaveText([
    "15",
    "3",
    "2",
    "1 / 2",
  ]);
  await identity.selectOption("D01");
  await expect(page.locator(".consult")).toContainText("Dr D");
  await expect(page.locator(".consult b")).toHaveText(["012", "013"]);
  await expect(page.locator(".exception")).toContainText("Calls paused");
  await expect(page.locator("main")).not.toContainText("Dr B");
  await page.goBack();
  await expect(page.locator("h1")).toHaveText("Reception dashboard");
  await page.goForward();
  await expect(page.locator("h1")).toHaveText("Doctor dashboard");
  await identity.selectOption("ADM01");
  await expect(
    page.locator('a[href="#consultation"],.fees,.consult'),
  ).toHaveCount(0);
  await context.setOffline(true);
  await expect(page.getByRole("status")).toContainText("Offline");
  await context.setOffline(false);
  await expect(page.getByRole("status")).toContainText("Snapshot");
  expect(await context.cookies()).toEqual([]);
});
test("mobile disclosure returns focus on Escape and moves it on selection", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/preview?role=doctor");
  const menu = page.getByRole("button", { name: "Menu" });
  await menu.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.locator("nav a").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await expect(page.locator("nav")).toBeHidden();
  await menu.click();
  await page.locator("header select").focus();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await menu.click();
  await page.locator('nav [href="#consultation"]').click();
  await expect(page.locator("h1")).toHaveText("Consultation");
  await expect(page.locator("h1")).toBeFocused();
  await expect(page.locator("nav")).toBeHidden();
  await page.goBack();
  await expect(page.locator(".consult")).toBeVisible();
});
for (const role of ["admin", "receptionist", "doctor"]) {
  test(
    role + " responsive walkthrough and accessibility",
    async ({ page, baseURL }) => {
      const failures: string[] = [];
      page.on("request", (r) => {
        if (
          !r.url().startsWith(baseURL + "/") ||
          r.method() !== "GET" ||
          r.url().includes("/api/")
        )
          failures.push(r.url());
      });
      page.on("pageerror", (e) => failures.push(e.message));
      page.on("console", (m) => {
        if (m.type() === "error") failures.push(m.text());
      });
      page.on("requestfailed", (r) => failures.push(r.url()));
      page.on("response", (r) => {
        if (r.status() >= 400) failures.push(r.url());
      });
      await page.goto("/preview?role=" + role);
      await expect(page.locator(".metrics")).toBeVisible();
      await page.evaluate(
        await (await import("node:fs/promises")).readFile(axe, "utf8"),
      );
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        if (width === 320)
          await page.evaluate(
            () => (document.documentElement.style.fontSize = "200%"),
          );
        for (const lang of ["en", "hi", "mr"]) {
          await page.locator("header select").selectOption(lang);
          await expect(page.locator("html")).toHaveAttribute("lang", lang);
          const layout = await page.evaluate(async () => {
            await document.fonts.ready;
            return {
              overflow: document.documentElement.scrollWidth > innerWidth,
              clipped: [
                ...document.querySelectorAll("button,select,a,h1,h2,dd,td"),
              ]
                .filter(
                  (e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 2,
                )
                .map((e) => e.textContent?.slice(0, 20)),
              small: [...document.querySelectorAll("button,select,a")].filter(
                (e) => e.clientHeight && e.getBoundingClientRect().height < 44,
              ).length,
            };
          });
          expect
            .soft(layout, lang + " " + width)
            .toEqual({ overflow: false, clipped: [], small: 0 });
          if (lang === "en" && (width === 360 || width === 1280)) {
            const issues = await page.evaluate(async () =>
              (
                await (
                  window as typeof window & { axe: typeof import("axe-core") }
                ).axe.run(document, {
                  runOnly: {
                    type: "tag",
                    values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
                  },
                })
              ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
            );
            expect.soft(issues).toEqual([]);
          }
        }
      }
      expect(failures).toEqual([]);
    },
  );
}
