import { test, expect } from "@playwright/test";
import { createRequire } from "node:module";
const axe = createRequire(process.cwd() + "/package.json").resolve(
  "axe-core/axe.min.js",
);
for (const [width, height] of [
  [320, 760],
  [390, 844],
  [768, 1024],
  [1440, 900],
  [1920, 1080],
] as const) {
  test("layout and accessibility " + width, async ({ page }) => {
    const issues: string[] = [];
    page.on("pageerror", (e) => issues.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") issues.push(m.text());
    });
    page.on("requestfailed", (r) => issues.push(r.url()));
    page.on("response", (r) => {
      if (r.status() >= 400 || new URL(r.url()).hostname !== "127.0.0.1")
        issues.push(r.url());
    });
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(page.locator("h1")).toBeVisible();
    await page.addScriptTag({ path: axe });
    for (const [locale, scale] of [
      ["en", "100"],
      ["hi", "125"],
      ["mr", "150"],
    ] as const) {
      if (locale !== "en") {
        await page.locator("header button[aria-haspopup]").click();
        const dialog = page.getByRole("dialog");
        await dialog.locator("select").first().selectOption(locale);
        await dialog.locator("select").last().selectOption(scale);
        await dialog.getByRole("checkbox").first().check();
        await dialog.getByRole("checkbox").last().check();
        await page.keyboard.press("Escape");
        await expect(
          page.locator("header button[aria-haspopup]"),
        ).toBeFocused();
      }
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect
        .poll(
          () =>
            page.evaluate(async () => {
              await document.fonts.ready;
              await new Promise((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(resolve)),
              );
              return [...document.querySelectorAll<HTMLElement>(".projection")]
                .filter((el) => el.offsetWidth)
                .flatMap((el, index) => {
                  const token = el.querySelector<HTMLElement>(".number")!;
                  const cabin = el.querySelector<HTMLElement>(".destination")!;
                  const elementWidth = {
                    projection: el.clientWidth,
                    parent: el.parentElement!.clientWidth,
                  };
                  const tokenRatio =
                    token.offsetHeight /
                    parseFloat(getComputedStyle(token).fontSize);
                  const cabinWidth = {
                    client: cabin.clientWidth,
                    scroll: cabin.scrollWidth,
                  };
                  const failures = [
                    elementWidth.projection < elementWidth.parent * 0.75 &&
                      "projection width",
                    tokenRatio >= 1.5 && "token height",
                    cabinWidth.client < 72 && "cabin width",
                    cabinWidth.scroll > cabinWidth.client && "cabin scroll",
                  ].filter(Boolean);
                  return failures.map(
                    (failure) =>
                      `${failure} ${el.parentElement!.className} ${index}: ${JSON.stringify({ elementWidth, tokenRatio, cabinWidth })}`,
                  );
                });
            }),
          { message: `queue fit ${locale} ${scale}% at ${width}px` },
        )
        .toEqual([]);
      const metrics = await page.evaluate(async () => {
        await document.fonts.ready;
        return {
          fonts: [...document.fonts]
            .filter((f) => f.status === "loaded")
            .map((f) => f.family),
          overflow: document.documentElement.scrollWidth > innerWidth,
          small: [...document.querySelectorAll("button,nav a,label.row")]
            .filter(
              (b) =>
                b.clientHeight &&
                (b.getBoundingClientRect().height < 48 ||
                  b.getBoundingClientRect().width < 48),
            )
            .map((b) => b.textContent),
          transition: getComputedStyle(document.querySelector("nav a")!)
            .transitionDuration,
          motion: getComputedStyle(document.querySelector(".number")!)
            .animationName,
        };
      });
      expect(metrics.fonts).toContain("Geist Variable");
      if (locale !== "en")
        expect(metrics.fonts).toContain("Noto Sans Devanagari Variable");
      expect(metrics.overflow).toBe(false);
      expect(metrics.small).toEqual([]);
      expect(metrics.transition).toBe("0s");
      expect(metrics.motion).toBe("none");
      const violations = await page.evaluate(async () => {
        const { violations } = await (
          window as typeof window & {
            axe: typeof import("axe-core");
          }
        ).axe.run(document, {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
          },
        });
        return violations.map((v) => [
          v.id,
          v.nodes.slice(0, 2).map((n) => n.target),
        ]);
      });
      expect.soft(violations).toEqual([]);
    }
    expect(issues).toEqual([]);
  });
}
test("invalid, rapid, interrupted and disabled interactions", async ({
  page,
}) => {
  await page.goto("/");
  const field = page.getByRole("textbox", { name: "Sample code" });
  await field.fill("12x");
  await field.press("Enter");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toHaveValue("12x");
  await field.fill("1234");
  const submit = page.getByRole("button", { name: "Check code" });
  await submit.evaluate((b) => {
    (b as HTMLButtonElement).click();
    (b as HTMLButtonElement).click();
    b.closest("form")!.requestSubmit();
  });
  await expect(submit).toBeDisabled();
  await expect(page.locator("[data-checks]")).toHaveAttribute(
    "data-checks",
    "1",
  );
  await expect(field).toHaveAttribute("readonly", "");
  await page.getByRole("navigation").getByText("Records").click();
  await expect(page.locator("form [role=status]")).toContainText(
    "Nothing was sent",
  );
  await expect(submit).toBeEnabled();
  await expect(page.locator(".option input").last()).toBeDisabled();
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Close" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(field).toHaveValue("1234");
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await page.getByRole("dialog").getByText("Clear", { exact: true }).click();
  await expect(field).toHaveValue("");
  await field.fill("4321");
  await field.press("Enter");
  await page.reload();
  await expect(field).toHaveValue("");
  await expect(page.locator("form [role=status]")).toBeEmpty();
});
test("table, keyboard tabs, stale projection and reflow", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.locator("tbody")).toContainText("Completed");
  await page.getByRole("button", { name: /Token/ }).click();
  await expect(page.locator("tbody tr").first()).toContainText("A51");
  await page.locator("main select").selectOption("arrived");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.getByRole("tab").first().press("ArrowRight");
  await expect(page.getByRole("tab").last()).toBeFocused();
  await expect(page.getByRole("tabpanel")).toContainText("Offline");
  await expect(page.getByRole("tabpanel")).toContainText("A42");
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addStyleTag({ content: "html{font-size:200%}" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("mobile wayfinding follows scroll and preserves a compact, named table", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const table = page.getByRole("table", { name: /Records/ });
  await expect(table.getByRole("columnheader")).toHaveCount(3);
  await expect(table.getByRole("row")).toHaveCount(6);
  expect((await table.boundingBox())!.height).toBeLessThan(350);
  await page.locator("#forms").evaluate((el) => el.scrollIntoView());
  await expect(page.locator("nav [aria-current]")).toHaveText("Forms");
  const tabs = page.getByRole("tab");
  await tabs.first().press("ArrowRight");
  await expect(tabs.last()).toHaveAttribute("aria-selected", "true");
  const [a, b] = await tabs.evaluateAll((els) =>
    els.map((el) => ({
      top: el.getBoundingClientRect().top,
      line: getComputedStyle(el).borderBottomColor,
    })),
  );
  expect(a!.top).toEqual(b!.top);
  expect(a!.line).not.toEqual(b!.line);
  await expect(page.getByRole("tabpanel")).toContainText(
    "Check your connection",
  );
});
test("local digits, scale and low data stay usable without additional media", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator("h1")).toBeVisible();
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.resourceType()));
  await page.locator("header button[aria-haspopup]").click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("select").first().selectOption("mr");
  await dialog.locator("select").last().selectOption("150");
  await dialog.getByRole("checkbox").first().check();
  await dialog.getByRole("checkbox").last().check();
  await page.keyboard.press("Escape");
  await expect(page.locator("nav svg").first()).toBeHidden();
  await expect(page.locator("nav a").first()).toHaveCSS(
    "transition-duration",
    "0s",
  );
  await expect(page.locator(".oc")).toHaveCSS("font-size", "24px");
  const code = page.getByRole("textbox");
  await code.fill("१२३४");
  await code.press("Enter");
  await expect(page.locator("[data-checks]")).toHaveAttribute(
    "data-checks",
    "1",
  );
  await expect(page.locator("form")).toHaveAttribute("aria-busy", "false");
  await expect(code).toHaveAttribute("aria-invalid", "false");
  expect(requests.filter((t) => t !== "font")).toEqual([]);
});
