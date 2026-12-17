import { expect, test, type Page } from "@playwright/test";
import { createRequire } from "node:module";

const axe = createRequire(process.cwd() + "/package.json").resolve(
  "axe-core/axe.min.js",
);
const sizes = [
  [320, 760],
  [360, 800],
  [390, 844],
  [768, 1024],
  [1024, 768],
  [1280, 900],
  [1440, 900],
  [1920, 1080],
];
const journeys = [
  "home",
  "find",
  "hospitals",
  "hospital",
  "doctors",
  "doctor",
  "book",
  "checkout",
  "confirmation",
  "live",
  "cancel",
  "appointments",
  "link-walk-in",
  "payments",
  "receipt",
  "reminders",
  "profile",
  "card",
  "family",
  "favourites",
  "notifications",
  "support",
  "security",
  "preferences",
];

async function audit(page: Page) {
  if (!(await page.evaluate(() => "axe" in window)))
    await page.addScriptTag({ path: axe });
  const issues = await page.evaluate(async () => {
    const { violations } = await (
      window as typeof window & { axe: typeof import("axe-core") }
    ).axe.run(document, {
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
      },
    });
    return violations.map((v) => [
      v.id,
      v.nodes.slice(0, 3).map((n) => n.target),
    ]);
  });
  expect.soft(issues, page.url()).toEqual([]);
}

async function checkLayout(page: Page, name: string) {
  const state = await page.evaluate(async () => {
    await document.fonts.ready;
    const root = document.documentElement;
    const clipped = [
      ...document.querySelectorAll(
        "main h1,main input,main button,main .action, main a,nav a,main .number, main .visit-token b",
      ),
    ]
      .filter((x) => x.clientWidth > 0 && x.scrollWidth > x.clientWidth + 2)
      .map((x) => x.textContent?.slice(0, 25));
    return {
      overflow: root.scrollWidth > innerWidth,
      clipped,
      headings: document.querySelectorAll("h1").length,
    };
  });
  expect
    .soft(state, name)
    .toEqual({ overflow: false, clipped: [], headings: 1 });
}

async function capture(page: Page, name: string, width: number) {
  if (!process.env.OCAIS_CAPTURE || ![360, 768, 1280].includes(width)) return;
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await page.screenshot({
    path: "docs/phase-6/screenshots/6c/" + name + "-" + width + ".png",
    animations: "disabled",
  });
}

for (const [width, height] of sizes) {
  test("responsive patient journey at " + width, async ({ page }) => {
    test.setTimeout(65000);
    const issues: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") issues.push(m.text());
    });
    page.on("pageerror", (e) => issues.push(e.message));
    page.on("requestfailed", (r) => issues.push(r.url()));
    page.on("response", (r) => {
      if (r.status() >= 400 || new URL(r.url()).hostname !== "127.0.0.1")
        issues.push(r.url());
    });
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(
      page
        .getByRole("main")
        .getByRole("link", { name: "Book Appointment", exact: true }),
    ).toHaveAttribute("href", "/login?intent=find");
    await expect(page.locator("body")).not.toContainText("OCAIS V2");
    await expect(page.locator('a[href*="preview"]')).toHaveCount(0);
    await expect(page.locator("#discover a")).toHaveCount(2);
    await checkLayout(page, "landing");
    await capture(page, "landing", width);
    if (width === 360 || width === 1280) await audit(page);
    await page.goto("/login");
    await expect(
      page.getByLabel("Mobile number", { exact: true }),
    ).toBeEnabled();
    await checkLayout(page, "login");
    await capture(page, "login", width);
    if (width === 360) await audit(page);
    await page.goto("/preview");
    await expect(page.locator(".demo-label")).toContainText("Sample data");
    for (const name of journeys) {
      await page.evaluate((key) => {
        location.hash = key;
      }, name);
      if (name !== "home") await expect(page.locator("h1")).toBeFocused();
      // Wait for the new fragment's screen even if the previous heading retained focus.
      await expect(page.locator("main")).toHaveAttribute("data-page", name);
      await checkLayout(page, name);
      const nav = page.locator(".app-nav nav a[aria-current]");
      await expect(nav).toHaveCount(1);
      if (name === "checkout" && width === 360) {
        for (let i = 0; i < 3; i++) {
          await page.keyboard.press("Tab");
          const visible = await page.evaluate(() => {
            const rect = document.activeElement!.getBoundingClientRect();
            const bar = document
              .querySelector(".app-nav")!
              .getBoundingClientRect();
            return (
              document.activeElement instanceof HTMLAnchorElement &&
              rect.top >= 0 &&
              rect.bottom <= bar.top
            );
          });
          expect(visible, "Focused checkout link clears the bottom bar").toBe(
            true,
          );
        }
        await page.evaluate(() => window.scrollTo(0, 0));
      }
      if (
        [
          "home",
          "book",
          "checkout",
          "confirmation",
          "live",
          "link-walk-in",
        ].includes(name)
      )
        await capture(page, name, width);
      if (
        width === 360 ||
        (width === 1280 &&
          ["home", "find", "checkout", "live", "profile"].includes(name))
      )
        await audit(page);
    }
    await page
      .locator("main .preferences select[name=language]")
      .selectOption("mr");
    await page
      .locator("main .preferences select[name=scale]")
      .selectOption("150");
    await page.locator("main .preferences input[name=senior]").check();
    await page.locator("main .preferences input[name=low]").check();
    await expect(page.locator(".oc")).toHaveAttribute("data-low", "true");
    await checkLayout(page, "preferences");
    for (const name of [
      "profile",
      "live",
      "book",
      "checkout",
      "link-walk-in",
      "family",
      "receipt",
    ]) {
      await page.evaluate((key) => {
        location.hash = key;
      }, name);
      await expect(page.locator("main")).toHaveAttribute("data-page", name);
      await checkLayout(page, "mr 150% " + name);
    }
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "mr");
    await expect(page.locator(".route-art")).toBeHidden();
    await checkLayout(page, "mr landing");
    const toggle = page.locator(".mobile-menu summary");
    await toggle.click();
    await expect(page.locator(".mobile-menu nav")).toBeVisible();
    await checkLayout(page, "mr menu");
    await page.keyboard.press("Escape");
    await page.locator("header select").selectOption("hi");
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    await checkLayout(page, "hi landing");
    await toggle.click();
    await checkLayout(page, "hi menu");
    await page.keyboard.press("Escape");
    expect(
      await page.evaluate(() =>
        [...document.fonts].some(
          (f) =>
            f.family.includes("Noto Sans Devanagari") && f.status === "loaded",
        ),
      ),
    ).toBe(true);
    await page.goto("/preview#live");
    await expect(page.locator(".queue")).toBeVisible();
    await checkLayout(page, "hi live");
    if (width === 320) {
      await page.evaluate(
        () => (document.documentElement.style.fontSize = "200%"),
      );
      await page.locator("header select").selectOption("en");
      await checkLayout(page, "en enlarged");
    }
    expect(issues).toEqual([]);
  });
}

test("keyboard menu, anchors and reversible accessibility settings", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".ticket-track i").first()).toHaveCSS(
    "animation-name",
    "none",
  );
  const menu = page.locator(".mobile-menu summary");
  await menu.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.locator(".mobile-menu nav a").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await expect(page.locator(".mobile-menu nav")).toBeHidden();
  await menu.click();
  await page.locator('.mobile-menu a[href="#guide"]').click();
  await expect(page.locator("#guide")).toBeFocused();
  await expect(page.locator('.mobile-menu a[href="#guide"]')).toHaveAttribute(
    "aria-current",
    "location",
  );
  expect(
    await page
      .locator("#guide")
      .evaluate(
        (el) =>
          el.getBoundingClientRect().top >=
          document.querySelector("header")!.getBoundingClientRect().bottom,
      ),
  ).toBe(true);
  const trigger = page.locator(".access > button");
  await trigger.click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("[name=language]").selectOption("hi");
  await dialog.locator("[name=scale]").selectOption("125");
  await dialog.locator("[name=senior]").check();
  await dialog.locator("[name=low]").check();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await expect(page.locator(".oc")).toHaveCSS("font-size", "20px");
  await trigger.click();
  await dialog.locator("[name=language]").selectOption("en");
  await dialog.locator("[name=scale]").selectOption("100");
  await dialog.locator("[name=senior]").uncheck();
  await dialog.locator("[name=low]").uncheck();
  await page.keyboard.press("Escape");
  await expect(page.locator(".oc")).toHaveCSS("font-size", "16px");
  await expect(page.locator(".route-art")).toBeVisible();
});

test("discovery, checkout interruption and cancellation stay read-only", async ({
  page,
  context,
}) => {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET" || r.url().includes("/api/"))
      requests.push(r.url());
  });
  await page.goto("/preview#find");
  const input = page.getByRole("searchbox");
  await input.fill("no such entry");
  await expect(page.locator(".visit-result")).toHaveCount(0);
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(input).toBeFocused();
  await input.fill("General medicine");
  await page.locator('.visit-tabs [href="#hospitals"]').click();
  await page.locator('main [href="#hospital"]').click();
  await page.locator('main [href="#doctor"]').click();
  await expect(page.locator("h1")).toHaveText("Dr A");
  await page.locator('main [href="#book"]').click();
  await expect(
    page.locator('input[type="date"], input[type="time"], .visit-slots'),
  ).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("10:30 AM");
  await expect(page.locator("main")).toContainText(
    "You cannot choose a consultation time or slot",
  );
  await expect(page.locator("main")).toContainText(
    "assigned only after verified booking confirmation",
  );
  await expect(page.locator("main")).toContainText("20–35 min");
  const join = page.getByRole("link", { name: "Pay ₹20 & Join Queue" });
  await expect(join).toBeEnabled();
  await expect(page.locator("main")).toContainText("non-refundable");
  await page.getByRole("radio", { name: /Member A \(mother\)/ }).check();
  await page.getByText("Preview availability states").click();
  for (const [label, message] of [
    ["Queue full", "Today’s queue is full"],
    ["Booking closed", "Online booking is closed"],
    ["Doctor absent", "Doctor unavailable today"],
    ["Stale data", "Availability may be out of date"],
  ]) {
    await page.getByRole("button", { name: label }).click();
    await expect(page.locator(".booking-availability")).toContainText(message);
    await expect(join).toBeDisabled();
  }
  await page.getByRole("button", { name: "Queue open" }).click();
  await expect(join).toBeEnabled();
  await context.setOffline(true);
  await expect(page.locator(".booking-availability")).toContainText(
    "You are offline",
  );
  await expect(join).toBeDisabled();
  await context.setOffline(false);
  await expect(join).toBeEnabled();
  await join.click();
  await expect(page.locator(".visit-summary")).toContainText(
    "Member A (mother)",
  );
  await expect(page.getByRole("button", { name: /Pay ₹20/ })).toBeDisabled();
  await expect(page.locator(".visit-warning")).toContainText("non-refundable");
  await page.goBack();
  await expect(
    page.getByRole("radio", { name: /Member A \(mother\)/ }),
  ).toBeChecked();
  await join.click();
  await page.reload();
  await expect(page.getByRole("button", { name: /Pay ₹20/ })).toBeDisabled();
  await page.getByRole("link", { name: "View sample confirmation" }).click();
  await expect(page.locator("main")).toContainText(
    "no booking, charge or valid token",
  );
  await expect(page.locator(".visit-token")).toContainText("046");
  await expect(page.locator("main")).toContainText(
    "Reopening this sample does not create another booking or token",
  );
  await page.evaluate(() => {
    location.hash = "confirmation";
  });
  await expect(page.locator(".visit-token")).toHaveCount(1);
  await page.locator('main [href="#live"]').click();
  const queue = page.locator(".queue");
  await expect(queue).toHaveAttribute("data-connection", "stale");
  await expect(queue).toContainText("Last called");
  await expect(queue).toContainText("Updates paused");
  await expect(queue).not.toContainText("Now serving");
  await expect(page.getByText("People ahead")).toBeVisible();
  await expect(page.locator(".visit-live-facts")).toContainText("20–35 min");
  await expect(page.locator(".visit-status-note")).toContainText(
    "No delay, recall or notification",
  );
  const departure = page.locator(".visit-departure-heading output");
  await expect(departure).toHaveText("9:50 AM");
  await page.getByLabel("Travel time").selectOption("10");
  await page.getByLabel("Arrival buffer").selectOption("10");
  await expect(departure).toHaveText("10:10 AM");
  await page.getByText("If you miss your turn").click();
  await expect(page.locator(".visit-recall[open]")).toContainText(
    "Do not assume a recall",
  );
  await context.setOffline(true);
  await expect(queue).toHaveAttribute("data-connection", "offline");
  await expect(queue.locator(".number")).toHaveText("042");
  await context.setOffline(false);
  await expect(queue).toHaveAttribute("data-connection", "stale");
  await page.locator('main [href="#cancel"]').click();
  await expect(page.locator(".visit-warning")).toContainText("non-refundable");
  await expect(
    page.getByRole("button", { name: "Confirm cancellation" }),
  ).toBeDisabled();
  await page.getByRole("link", { name: "Keep appointment" }).click();
  await expect(queue).toBeVisible();
  expect(requests).toEqual([]);
});

test("links a walk-in receipt as a safe synthetic contract", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET" || request.url().includes("/api/"))
      requests.push(request.url());
  });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/preview#appointments");
  await page.getByRole("link", { name: /Link a walk-in visit/ }).click();
  await expect(page.locator("h1")).toBeFocused();
  await expect(page.locator("main")).toContainText(
    "Never use a one-time code, PIN or password as the reference",
  );

  const check = page.getByRole("button", { name: "Check reference" });
  await expect(check).toBeDisabled();
  const input = page.getByLabel("Receipt reference");
  await input.fill("BAD");
  await check.click();
  await expect(page.locator(".walk-in-result[role=alert]")).toContainText(
    "Use the format WI-2026-1213-046",
  );
  await expect(input).toHaveAttribute("aria-invalid", "true");

  await input.fill("WI-2026-1213-046");
  await check.click();
  const pending = page.locator(".walk-in-result[role=status]");
  await expect(pending).toContainText("Verification pending");
  await check.click();
  await expect(page.getByText("Verification pending")).toHaveCount(1);

  await page.getByText("Preview sample states").click();
  await page.getByRole("button", { name: "Already linked" }).click();
  await expect(page.locator(".walk-in-result[role=status]")).toContainText(
    "Synthetic linked result",
  );
  await expect(page.locator(".walk-in-result[role=status]")).toContainText(
    "No second appointment, payment or tracking entitlement",
  );
  await page.getByRole("button", { name: "Unavailable reference" }).click();
  await expect(page.locator(".walk-in-result[role=alert]")).toContainText(
    "does not confirm whether another patient",
  );
  expect(requests).toEqual([]);
});

test("sensitive screens and receipts do not confer authority", async ({
  page,
}) => {
  await page.goto("/preview#profile");
  await page.locator('main [href="#family"]').click();
  await page.locator("summary").first().click();
  await expect(page.locator("main")).toContainText("requires permission");
  await page.locator('main [href="#profile"]').click();
  await page.locator('main [href="#card"]').click();
  await expect(
    page.getByRole("button", { name: "Revoke QR code" }),
  ).toBeDisabled();
  await expect(page.locator("main canvas, main img")).toHaveCount(0);
  await page.locator('nav [href="#appointments"]').click();
  await page.locator('main [href="#payments"]').click();
  await page.locator('main [href="#receipt"]').click();
  await expect(
    page.getByRole("button", { name: "Download PDF" }),
  ).toBeDisabled();
  await page.locator('main [href="#support"]').click();
  await page.getByText("I was charged but have no booking").click();
  await expect(page.locator("details[open]")).toContainText("Never share");
  await page.goto("/dashboard#live");
  await expect(page).toHaveURL(/\/login\?expired=1/);
  await expect(page.locator(".demo-label")).toHaveCount(0);
});

test("public content and disclosures remain usable without JavaScript", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL,
    viewport: { width: 360, height: 800 },
  });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.locator("h1")).toBeVisible();
  await page.locator(".mobile-menu summary").click();
  await page.locator('.mobile-menu a[href="#faq"]').click();
  await page.locator(".mobile-menu summary").click();
  await page.locator("#faq summary").first().click();
  await expect(page.locator("#faq details[open] p")).toBeVisible();
  await expect(page.locator("#fees")).toContainText("non-refundable");
  await context.close();
});

test("hospital-first search and scoped directory survive navigation", async ({
  page,
}) => {
  await page.goto("/preview#find");
  const tabs = page.locator(".visit-tabs a");
  await expect(tabs).toHaveText(["All", "Doctors", "Hospitals"]);
  await expect(tabs.last()).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".hospital-row")).toHaveCount(3);
  await expect(page.locator(".doctor-row")).toHaveCount(0);
  await tabs.first().click();
  const search = page.getByRole("searchbox");
  await search.fill("440001");
  await expect(page.locator(".hospital-row")).toHaveCount(1);
  await expect(page.locator(".doctor-row")).toHaveCount(2);
  await tabs.nth(1).click();
  await expect(page.locator(".hospital-row")).toHaveCount(0);
  await search.fill("Dr D");
  await expect(page.locator(".doctor-row")).toHaveCount(1);
  await page.getByRole("button", { name: "Clear" }).click();
  await tabs.last().click();
  await search.fill("Nagpur");
  await page.locator(".hospital-row").click();
  await expect(page).toHaveURL(/#hospital\?site=1$/);
  await page.reload();
  await expect(page.locator("h1")).toHaveText("Clinic B");
  await expect(page.locator(".doctor-row")).toHaveCount(2);
  await page.getByRole("link", { name: /Dr D/ }).click();
  await expect(page.locator("h1")).toHaveText("Dr D");
  await expect(page.locator("main")).toContainText("Clinic B");
  await page.locator('a[href^="#book"]').click();
  await expect(page.locator(".visit-summary")).toContainText("Dr D");
  await expect(page.locator(".visit-summary")).toContainText("Clinic B");
  await expect(page.getByRole("radio", { name: "Myself" })).toBeChecked();
  await page.getByRole("link", { name: /Join Queue/ }).click();
  await expect(page).toHaveURL(/#checkout\?id=d$/);
  await page.reload();
  await expect(page.locator(".visit-summary")).toContainText("Clinic B");
  await page.getByText("View sample confirmation").click();
  await expect(page.locator(".visit-summary")).toContainText("Dr D");
});

test("specialty deep link, filter removal, history and offline discovery", async ({
  page,
  context,
}) => {
  await page.goto("/preview");
  await expect(page.locator(".specialties a")).toHaveCount(8);
  await page.getByRole("link", { name: "Cardiology" }).press("Enter");
  await expect(page).toHaveURL(/#doctors\?specialty=cardiology$/);
  await page.reload();
  await expect(page.locator(".visit-tabs [aria-current]")).toHaveText(
    "Doctors",
  );
  await expect(page.locator(".doctor-row")).toHaveCount(1);
  await expect(page.locator(".doctor-row")).toContainText("Dr D");
  await page.locator(".remove-filter").click();
  await expect(page.locator(".doctor-row")).toHaveCount(8);
  await page.goBack();
  await expect(page.locator(".doctor-row")).toHaveCount(1);
  await context.setOffline(true);
  await expect(page.locator(".doctor-row .action")).toBeDisabled();
  await expect(page.locator(".doctor-row")).not.toContainText("Est. wait");
});

test("review action clears navigation and senior mode preserves independent scale", async ({
  page,
}) => {
  for (const [width, height] of [
    [360, 800],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/preview#book");
    const join = page.getByRole("link", { name: /Join Queue/ });
    await expect(join).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const box = (await join.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.y + box.height).toBeLessThanOrEqual(
      (await page.locator(".app-nav").boundingBox())!.y,
    );
  }
  await page.goto("/preview#preferences");
  const main = page.locator("main");
  await expect(main).toHaveCSS("font-size", "15px");
  const senior = main.locator("[name=senior]");
  await senior.check();
  await expect(main).toHaveCSS("font-size", "20px");
  await main.locator("[name=scale]").selectOption("150");
  await senior.uncheck();
  await expect(main).toHaveCSS("font-size", "22.5px");
  await page.setViewportSize({ width: 320, height: 800 });
  await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
  for (const name of ["home", "doctors", "book"]) {
    await page.evaluate((key) => (location.hash = key), name);
    await expect(main).toHaveAttribute("data-page", name);
    await checkLayout(page, name + " enlarged");
  }
});

test("sample ticket separates the paused call from the patient's token", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/preview");
  const ticket = page.locator(".today-visit");
  await expect(ticket.locator(".visit-token b")).toHaveText("046");
  await expect(ticket).toContainText("Last called 042");
  await expect(ticket).toContainText("Updates paused");
  await expect(ticket).toContainText("10:10 AM IST");
  const track = ticket.getByRole("link", { name: "Track queue" });
  await track.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".queue")).toHaveAttribute(
    "data-connection",
    "stale",
  );
  await page.goBack();
  await page.context().setOffline(true);
  await expect(ticket).toContainText(/offline/i);
  await expect(ticket.locator(".visit-token b")).toHaveText("046");
});
