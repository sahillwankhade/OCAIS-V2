import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
const scan = "http://127.0.0.1:4320/preview",
  board = "http://127.0.0.1:4321/preview";
const click = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).click();
const settings = (p: Page) => p.locator("summary").click();
test("arrival is optional, idempotent and independent of manual staff verification", async ({
  page: p,
}) => {
  await p.goto(scan);
  await expect(p.getByLabel("Language")).toBeVisible();
  await p.keyboard.press("Tab");
  await expect(p.getByLabel("Language")).toBeFocused();
  await click(p, "Simulate scan · A46");
  await expect(p.getByLabel("Result")).toHaveText("Arrival verified");
  await click(p, "Reset");
  await expect(p.getByRole("button", { name: /Simulate scan/ })).toBeFocused();
  await p.getByLabel("Sample reference").fill("A46");
  await click(p, "Verify reference");
  await expect(p.getByLabel("Result")).toHaveText("Already checked in");
  await settings(p);
  for (const [code, msg] of [
    ["BAD", "Invalid QR"],
    ["OTHER", "Wrong hospital"],
    ["OLD", "QR expired"],
    ["DAY", "Different consultation day"],
    ["HOLD", "On hold"],
    ["MISS", "Missed call"],
    ["CANCEL", "cancelled"],
    ["DONE", "completed"],
  ]) {
    await p.getByLabel("Sample QR").selectOption(code);
    await click(p, "Simulate scan · " + code);
    await expect(p.getByLabel("Result")).toContainText(msg);
  }
});
test("camera denial, failure, unavailability and manual fallback", async ({
  page: p,
}) => {
  await p.goto(scan);
  await settings(p);
  for (const [i, text] of [
    "permission denied",
    "unavailable",
    "Scan failed",
  ].entries()) {
    await p.getByLabel("Camera simulation").selectOption(String(i + 1));
    await click(p, "Simulate scan · A46");
    await expect(p.getByLabel("Result")).toContainText(text);
  }
  await p.getByLabel("Sample reference").fill("A46");
  await click(p, "Verify reference");
  await expect(p.getByLabel("Result")).toHaveText("Arrival verified");
});
for (const [portal, url] of [
  ["scan", scan],
  ["display", board],
]) {
  test(
    portal + " rejects invalid routes, host and station API",
    async ({ request }) => {
      expect(
        (
          await request.get(url, { headers: { host: "example.invalid" } })
        ).status(),
      ).toBe(404);
      expect((await request.post(url)).status()).toBe(404);
      expect(
        (await request.get(new URL("/api/station", url).href)).status(),
      ).toBe(404);
    },
  );
  test(
    portal + " station lifecycle, stale and offline recovery",
    async ({ page: p }) => {
      await p.goto(url);
      await settings(p);
      await p.getByLabel("Station name").fill("Hall 2");
      for (const action of [
        "Disconnect",
        "Simulate stale",
        "Revoke device",
        "Expire lease",
      ]) {
        if (url === scan) await p.getByLabel("Sample reference").fill("A46");
        await click(p, action);
        await expect(p.getByRole("alert")).toBeVisible();
        if (url === scan)
          await expect(p.getByLabel("Sample reference")).toBeDisabled();
        else await expect(p.locator("article")).toHaveCount(0);
        if (["Disconnect", "Simulate stale"].includes(action)) {
          await click(p, "Reconnect and refresh");
          if (url === scan)
            await expect(p.getByLabel("Sample reference")).toHaveValue("");
          else
            await expect(p.locator(".called strong").first()).toHaveText("043");
        } else {
          await expect(p.getByText("Reconnect and refresh")).toHaveCount(0);
          await p.reload();
          await settings(p);
        }
      }
    },
  );
}
test("independent public queues, limited scopes and breaks", async ({
  page: p,
}) => {
  await p.goto(board);
  const rows = p.locator("article"),
    a = rows.first(),
    e = rows.nth(1);
  await expect(rows).toHaveCount(3);
  await expect(a.locator("strong")).toHaveText(["042", "—"]);
  await expect(a.locator(".next b")).toHaveText(["043", "044", "046"]);
  await expect(e.locator("strong")).toHaveText(["017", "018"]);
  await expect(p.locator("body")).not.toContainText(
    /WI-|₹|patient|mobile|regular|paid|upi|cash|notes/i,
  );
  for (const scope of ["solo", "dept0", "cabin3", "A"]) {
    await p.getByLabel("View").selectOption(scope);
    await expect(rows).toHaveCount(1);
    await expect(a).toContainText("Cabin 3");
  }
  await p.getByLabel("View").selectOption("all");
  await settings(p);
  for (const [i, text] of [
    "Doctor break",
    "Hospital break",
    "Indefinite break",
    "Bookings stopped",
    "Doctor absent",
    "Hospital closed",
  ].entries()) {
    await p.getByLabel("Service scenario").selectOption(String(i + 1));
    await expect(a).toContainText(text);
    await expect(a.locator("strong").first()).toHaveText("042");
    await expect(e.locator(".called strong")).toHaveText(
      [0, 3, 4].includes(i) ? "018" : "—",
    );
    if (i === 2) await expect(a).not.toContainText("Until");
  }
});
test("only distinct calls speak, never snapshots or reconnect", async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        cancel() {},
        getVoices: () => [{ lang: "en-IN", localService: true }],
        speak: (u: SpeechSynthesisUtterance) => {
          sessionStorage.setItem(
            "testCalls",
            (sessionStorage.getItem("testCalls") || "") + u.text + "|",
          );
          u.onstart?.(new Event("start") as SpeechSynthesisEvent);
        },
      },
    });
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      value: class {
        constructor(public text: string) {}
      },
    });
  });
  await p.goto(board);
  await click(p, "Enable sound");
  await settings(p);
  await click(p, "Receive new call");
  await click(p, "Repeat event");
  await click(p, "Receive verified recall");
  await click(p, "Disconnect");
  await click(p, "Reconnect and refresh");
  await p.reload();
  await click(p, "Enable sound");
  await settings(p);
  await click(p, "Repeat event");
  expect(await p.evaluate(() => sessionStorage.getItem("testCalls"))).toBe(
    "Token 0 4 3, please go to cabin 3|".repeat(2),
  );
});
test("blocked audio preserves visible call", async ({ page: p }) => {
  await p.addInitScript(() =>
    Object.defineProperty(window, "speechSynthesis", { value: undefined }),
  );
  await p.goto(board);
  await click(p, "Enable sound");
  await settings(p);
  await click(p, "Receive new call");
  await expect(p.getByText(/Audio unavailable/)).toBeVisible();
  await expect(p.locator(".called strong").first()).toHaveText("043");
});
for (const [width, height] of [
  [320, 720],
  [390, 844],
  [768, 1024],
  [1280, 720],
  [1920, 1080],
  [1080, 1920],
]) {
  test("responsive stations " + width, async ({ page: p }) => {
    await p.setViewportSize({ width, height });
    for (const url of width <= 768 ? [scan, board] : [board]) {
      await p.goto(url);
      for (const [index, locale] of ["en", "hi", "mr"].entries()) {
        await p.locator("header select").selectOption(String(index));
        await expect(p.locator("html")).toHaveAttribute("lang", locale);
        await p.evaluate(() => document.fonts.ready);
        expect(
          await p.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
        if (url === board)
          expect(
            await p
              .locator("article strong")
              .evaluateAll((nodes) =>
                nodes.every(
                  (n) =>
                    n.scrollWidth <= n.clientWidth + 1 &&
                    n.clientHeight <
                      parseFloat(getComputedStyle(n).lineHeight) * 1.2,
                ),
              ),
          ).toBe(true);
        if (width >= 1080)
          expect(
            (await p.locator(".board").boundingBox())!.height +
              (await p.locator(".board").boundingBox())!.y,
          ).toBeLessThanOrEqual(height);
        if (
          process.env.OCAIS_CAPTURE &&
          index === (width === 768 ? 1 : width === 1080 ? 2 : 0)
        )
          await p.screenshot({
            path:
              "docs/phase-6/screenshots/6f/" +
              (url === scan ? "scan" : "display") +
              "-" +
              width +
              ".png",
            fullPage: width < 1080,
          });
      }
    }
  });
}
test("axe and reduced motion", async ({ page: p }) => {
  for (const url of [scan, board]) {
    await p.goto(url);
    await settings(p);
    await p.evaluate(
      readFileSync(require.resolve("axe-core/axe.min.js"), "utf8"),
    );
    const issues = await p.evaluate(async () =>
      (
        await (
          window as unknown as { axe: typeof import("axe-core") }
        ).axe.run()
      ).violations.map((x) => [x.id, x.nodes[0].target]),
    );
    expect(issues).toEqual([]);
  }
});
test("browser network recovery needs a fresh snapshot and never submits a pending scan", async ({
  page: p,
  context,
}) => {
  await p.goto(scan);
  await p.getByLabel("Sample reference").fill("A46");
  await context.setOffline(true);
  await expect(p.getByRole("alert")).toContainText("Offline");
  await context.setOffline(false);
  await expect(p.getByRole("alert")).toContainText("Stale snapshot");
  await click(p, "Reconnect and refresh");
  await expect(p.getByText(/Connection restored/)).toBeVisible();
  await expect(p.getByLabel("Sample reference")).toHaveValue("");
  await click(p, "Simulate scan · A46");
  await expect(p.getByLabel("Result")).toHaveText("Arrival verified");
});
test("automatic lease expiry hides the board without a refresh", async ({
  page: p,
}) => {
  await p.clock.install();
  await p.goto(board);
  await expect(p.locator("article")).toHaveCount(3);
  await p.clock.fastForward(8 * 3600000 + 1000);
  await expect(p.getByRole("alert")).toContainText("Lease expired");
  await expect(p.locator("article")).toHaveCount(0);
});
