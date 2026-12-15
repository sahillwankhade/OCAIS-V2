import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const url = "/preview?role=receptionist";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function route(page: Page, id: string) {
  await page.evaluate((x) => {
    location.hash = x;
  }, id);
  await expect(page.locator('nav [aria-current="location"]')).toHaveAttribute(
    "href",
    "#" + (id === "arrival" ? "visits" : id),
  );
}
async function choose(p: Page, id = "P101") {
  await button(p, id).click();
  await button(p, "Select").click();
  await p.getByLabel(/Identity, consent/).check();
}
async function paid(p: Page) {
  await choose(p);
  await button(p, "Paid · ₹20").click();
}
test("task lookup, consent, duplicate warning and assisted minor", async ({
  page: p,
}) => {
  await p.goto(url + "#lookup");
  const search = p.getByRole("searchbox");
  await search.fill("missing");
  await expect(p.locator("main")).toContainText("No match");
  await button(p, "P000").click();
  await expect(p.locator(".exception")).toContainText("unavailable");
  for (const x of ["P104", "P105"]) {
    await button(p, x).click();
    await expect(button(p, "Select")).toBeDisabled();
  }
  await button(p, "0000000001").click();
  await expect(button(p, "Select")).toHaveCount(2);
  await button(p, "Select").last().click();
  await expect(p.locator("main")).toContainText("Authorized beneficiary");
  await button(p, "Change").click();
  await button(p, "Assisted registration").click();
  await p.getByLabel("Full name").fill("Test S");
  await p.getByLabel("Mobile number").fill("0000000001");
  await p.getByLabel("Age", { exact: true }).fill("12");
  await p.getByLabel("Gender").selectOption({ index: 1 });
  await p.getByLabel(/guardian and relationship/).fill("Test A · parent");
  await button(p, "Use sample record").click();
  await expect(p.locator("form")).toBeVisible();
  await p.getByLabel(/Privacy explained/).check();
  await button(p, "Use sample record").click();
  await expect(p.getByRole("alert")).toContainText("duplicate");
  await p.getByLabel("Mobile number").fill("0000000003");
  await button(p, "Use sample record").click();
  await expect(p.locator("main")).toContainText("Unlinked");
  await p.getByLabel(/Identity, consent/).check();
  await button(p, "Confirm sample booking").click();
  await route(p, "lookup");
  await p.getByRole("searchbox").fill("0000000003");
  await expect(p.locator(".match")).toContainText("Test S");
});
test("capacity, regular booking, repeat submission, manual arrival and one upgrade", async ({
  page: p,
  context,
}) => {
  await p.goto(url + "#booking");
  await choose(p, "CARD-P103");
  await expect(p.getByRole("radio").nth(1)).toBeDisabled();
  await p.locator("summary").click();
  for (const condition of ["full", "absent"]) {
    await p.getByLabel("Availability", { exact: true }).selectOption(condition);
    await expect(button(p, "Confirm sample booking")).toHaveCount(0);
  }
  await p.getByLabel("Availability", { exact: true }).selectOption("open");
  await context.setOffline(true);
  await expect(p.getByRole("alert")).toContainText("Offline");
  await context.setOffline(false);
  await button(p, "Confirm sample booking").evaluate((b: HTMLElement) => {
    b.click();
    b.click();
  });
  const ticket = p.locator(".pass");
  await expect(ticket).toContainText("WI-2026-1213-047");
  await route(p, "arrival");
  await p.getByRole("searchbox").fill("047");
  await button(p, "Record arrival").click();
  await expect(p.locator(".visit-list")).toContainText("Already checked in");
  await route(p, "queue");
  await expect(p.locator(".metrics dd")).toHaveText([
    "042",
    "043",
    "4",
    "0",
    "1",
    "0",
  ]);
  await button(p, "Verify & recall · 040").click();
  await expect(p.getByRole("dialog")).toContainText(
    "check-in flag is historical",
  );
  await p.keyboard.press("Escape");
  await p
    .getByRole("combobox", { name: "Doctor", exact: true })
    .selectOption("Dr E");
  await expect(p.locator(".shift-status .exception")).toContainText("paused");
  await route(p, "booking");
  await expect(ticket).toContainText("Checked in");
  await button(p, "Start another booking").click();
  await choose(p, "CARD-P103");
  await expect(p.locator("main")).toContainText("Active visit already exists");
  await route(p, "visits");
  await p.getByRole("searchbox").fill("P103");
  await button(p, "Upgrade tracking").click();
  await p.getByLabel(/Identity, consent/).check();
  await button(p, "Collect Cash").click();
  const issue = button(p, "Confirm cash & upgrade");
  await expect(issue).toBeDisabled();
  await p.getByLabel(/physically/).check();
  await p.getByLabel(/Simulate lost/).check();
  await issue.evaluate((b: HTMLElement) => {
    b.click();
    b.click();
  });
  await button(p, "Recover existing result").click();
  await expect(ticket).toContainText("047");
  await expect(ticket).toContainText("Checked in");
  await route(p, "visits");
  await p.getByRole("searchbox").fill("P103");
  await expect(button(p, "Upgrade tracking")).toHaveCount(0);
  await route(p, "collections");
  await expect(p.locator(".metrics dd")).toHaveText([
    "₹60",
    "₹40",
    "₹20",
    "₹40",
  ]);
  await p.getByLabel("Activity date").fill("2026-12-12");
  await expect(p.locator(".metrics dd")).toHaveText(["₹0", "₹0", "₹0", "₹0"]);
});
test("one non-payable intent survives dismissal and interruption until reconciled", async ({
  page: p,
  context,
}) => {
  await p.goto(url + "#booking");
  await paid(p);
  const pay = button(p, "Pay Online"),
    cash = button(p, "Collect Cash"),
    dialog = p.getByRole("dialog"),
    response = dialog.locator("select");
  await pay.focus();
  await pay.evaluate((b: HTMLElement) => {
    b.click();
    b.click();
  });
  await expect(dialog).toHaveCount(1);
  await expect(dialog).toContainText("₹20.00");
  await expect(dialog).toContainText("cannot scan");
  await expect(dialog.locator("input,canvas,img")).toHaveCount(0);
  const id = await dialog.locator(".qr-demo small").innerText();
  await context.setOffline(true);
  await expect(dialog).toContainText("Connection interrupted");
  await context.setOffline(false);
  await p.keyboard.press("Escape");
  await expect(button(p, "Resume online")).toBeFocused();
  await expect(cash).toBeDisabled();
  await route(p, "visits");
  await expect(button(p, "Upgrade tracking").first()).toBeDisabled();
  await p.goBack();
  for (const state of [
    "generating",
    "waiting",
    "verifying",
    "failed",
    "expired",
    "unknown",
    "clear",
  ]) {
    await button(p, "Resume online").click();
    await expect(dialog).toContainText(id);
    await response.selectOption(state);
    await p.keyboard.press("Escape");
    if (state !== "clear") await expect(cash).toBeDisabled();
  }
  await expect(cash).toBeEnabled();
  await pay.click();
  await expect(dialog).toContainText(id);
  await response.selectOption("pending");
  await expect(response.locator('[value="clear"]')).toBeDisabled();
  await response.selectOption("verified");
  await button(p, "View sample fulfilment").click();
  await expect(p.locator(".pass")).toContainText("UPI ₹20.00");
  await button(p, "Print documents").click();
  await button(p, "Payment receipt").click();
  await expect(p.locator(".printout")).toContainText("UPI · ₹20.00");
  await p.reload();
  await expect(p.locator(".pass")).not.toContainText("047");
});
test("late payment, site change and role change clear the previous desk", async ({
  page: p,
}) => {
  await p.goto(url + "#booking");
  await paid(p);
  await button(p, "Pay Online").click();
  await p.locator("dialog select").selectOption("late");
  await p.keyboard.press("Escape");
  await expect(button(p, "Collect Cash")).toBeDisabled();
  await p.getByLabel("Sample facility").selectOption("b");
  await route(p, "booking");
  await expect(p.locator("main")).not.toContainText("Mira");
  await paid(p);
  await expect(button(p, "Collect Cash")).toBeDisabled();
  await expect(button(p, "Pay Online")).toBeEnabled();
  await expect(p.locator('[href="#collections"]')).toHaveCount(0);
  await p.getByLabel("Sample identity").selectOption("D01");
  await expect(p.locator(".desk")).toHaveCount(0);
  await p.goBack();
  await expect(p.locator("main")).not.toContainText("Mira");
});
test("cash receipt, private print isolation, reprint and ownership checks", async ({
  page: p,
}) => {
  await p.goto(url + "#booking");
  await paid(p);
  await button(p, "Collect Cash").click();
  const issue = button(p, "Confirm Cash & Issue Token");
  await expect(issue).toBeDisabled();
  await p.getByLabel(/physically/).check();
  await issue.click();
  await button(p, "Print documents").click();
  await expect(p.locator(".printout")).not.toContainText("₹");
  await button(p, "Payment receipt").click();
  await p.evaluate(() => {
    window.print = () => {
      document.body.dataset.printed = "true";
    };
  });
  for (const size of ["58", "80", "ordinary"]) {
    await p.getByLabel("Paper").selectOption(size);
    await button(p, "Print sample").click();
    await p.emulateMedia({ media: "print" });
    const text = await p.locator("body").innerText();
    expect(text).toContain("SAMPLE — NOT VALID");
    expect(text).toContain("047");
    expect(text).toContain("Cash · ₹20.00");
    expect(text).not.toMatch(
      /Mira|Sample role|Desk A|Print sample|Language|Sample only/,
    );
    await expect(p.locator("header")).toBeHidden();
    await expect(p.locator("aside")).toBeHidden();
    await p.emulateMedia({ media: "screen" });
  }
  await expect(p.locator("body")).toHaveAttribute("data-printed", "true");
  await p.locator("summary").click();
  for (const state of [
    "pending",
    "denied",
    "conflict",
    "already",
    "current",
  ] as const) {
    await p.getByLabel("Sample ownership check").selectOption(state);
    await expect(p.locator(".desk [role=status]")).toHaveText(
      {
        pending: /pending/,
        denied: /unavailable/,
        conflict: /unavailable/,
        already: /no change/,
        current: /Verified/,
      }[state],
    );
  }
  await p.getByRole("searchbox").fill("WI-2026-1213-D-013");
  await expect(p.locator(".printout")).toHaveCount(0);
  await route(p, "collections");
  await expect(p.locator(".metrics dd").first()).toHaveText("₹60");
});
test("QR arrival blocks invalid and cancelled visits and leaves consultations alone", async ({
  page: p,
  context,
}) => {
  await p.goto(url + "#arrival");
  await p.locator(".desk summary").click();
  for (const x of [
    "WRONG-SITE",
    "WRONG-VISIT",
    "EXPIRED",
    "WI-2026-1213-041",
  ]) {
    await button(p, x).click();
    await expect(button(p, "Record arrival")).toHaveCount(0);
  }
  await button(p, "QR-WI-2026-1213-046").click();
  await context.setOffline(true);
  await expect(button(p, "Record arrival")).toBeDisabled();
  await context.setOffline(false);
  await button(p, "Record arrival").click();
  await expect(button(p, "Record arrival")).toHaveCount(0);
  await route(p, "visits");
  await p.getByLabel("Visit state").selectOption("consulting");
  await expect(p.locator(".visit-row:not(.headings)")).toHaveCount(2);
});
test("desk reflow, language, WCAG checks and local traffic", async ({
  page: p,
  baseURL,
}) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    if (
      !r.url().startsWith(baseURL + "/") ||
      r.method() !== "GET" ||
      r.url().includes("/api/")
    )
      errors.push(r.url());
  });
  p.on("requestfailed", (r) => errors.push(r.url()));
  await p.goto(url + "#booking");
  await paid(p);
  await p.evaluate(
    await readFile(
      createRequire(process.cwd() + "/package.json").resolve(
        "axe-core/axe.min.js",
      ),
      "utf8",
    ),
  );
  for (const [width, height] of [
    [1280, 900],
    [360, 800],
    [320, 760],
  ]) {
    await p.setViewportSize({ width, height });
    if (width === 320)
      await p.evaluate(
        () => (document.documentElement.style.fontSize = "200%"),
      );
    for (const lang of ["en", "hi", "mr"]) {
      await p.locator("header select").selectOption(lang);
      for (const id of [
        "lookup",
        "visits",
        "arrival",
        "queue",
        "activity",
        "collections",
        "slips",
        "booking",
        "dialog",
      ]) {
        if (id === "dialog") await p.locator(".payment button").first().click();
        else await route(p, id);
        const clipped = await p.evaluate(async () => {
          await document.fonts.ready;
          return [
            ...document.querySelectorAll(
              "html,.desk button,.desk select,.desk a,.desk h2,.desk dialog,.desk .printout",
            ),
          ]
            .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2)
            .map((e) => e.tagName + e.textContent?.slice(0, 12));
        });
        expect.soft(clipped, [id, width, lang].join(" ")).toEqual([]);
        if (width === 1280 && lang === "en") {
          const issues = await p.evaluate(async () =>
            (
              await (
                window as typeof window & { axe: typeof import("axe-core") }
              ).axe.run(document, {
                runOnly: {
                  type: "tag",
                  values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
                },
              })
            ).violations.map((v) => [
              v.id,
              v.nodes.slice(0, 2).map((n) => n.target),
            ]),
          );
          expect.soft(issues, id).toEqual([]);
        }
        if (id === "dialog") await p.keyboard.press("Escape");
      }
    }
  }
  expect(errors).toEqual([]);
});
test("intentional handover stops one timer, duplicate events and ordinary check-in do not advance it", async ({
  page: p,
}) => {
  await p.goto(url + "#queue");
  const enter = button(p, "Confirm entry · 043");
  await enter.evaluate((b: HTMLElement) => {
    b.click();
    b.click();
  });
  const metrics = p.locator(".metrics dd");
  await expect(metrics.first()).toHaveText("043");
  await button(p, "+5 min").click();
  await expect(p.locator(".shift-status")).toContainText("Elapsed 5 min");
  await route(p, "arrival");
  await p.getByRole("searchbox").fill("046");
  await button(p, "Record arrival").click();
  await route(p, "queue");
  await expect(metrics.first()).toHaveText("043");
  await button(p, "Finish Consultation").click();
  await expect(metrics.first()).toHaveText("—");
  await route(p, "visits");
  for (const [token, time] of [
    ["042", "8"],
    ["043", "5"],
  ]) {
    await p.getByRole("searchbox").fill(token);
    await expect(p.locator(".visit-list")).toContainText(
      time + " min · Documentation pending",
    );
  }
});
const queueRow = (p: Page, token: string) =>
  p.getByRole("row").filter({ hasText: "Token " + token });
async function hold(p: Page, token: string, reason = "Verified absence") {
  await queueRow(p, token)
    .getByRole("button", { name: "Hold", exact: true })
    .click();
  await p.getByRole("dialog").getByRole("button", { name: reason }).click();
}
async function unhold(p: Page, token: string) {
  await p
    .getByRole("button", { name: "Unhold · " + token, exact: true })
    .click();
  await expect(button(p, "Confirm return")).toBeDisabled();
  await p
    .getByLabel("Patient has returned and is ready now", { exact: true })
    .check();
  await button(p, "Confirm return").click();
}
test("owner scenario recalls a missed patient and drains the active queue", async ({
  page: p,
}) => {
  await p.goto(url + "#queue");
  await hold(p, "043");
  await hold(p, "045");
  await button(p, "Finish Consultation").click();
  await expect(p.locator(".metrics dd").nth(1)).toHaveText("046");
  await expect(p.locator(".visit-list")).toContainText("Missed · 1");
  await expect(queueRow(p, "046")).toContainText("Arrival unrecorded");

  await button(p, "Verify & recall · 040").click();
  await expect(button(p, "Confirm verified recall")).toBeDisabled();
  await p
    .getByLabel("Patient is physically present and ready now", {
      exact: true,
    })
    .check();
  await button(p, "Confirm verified recall").click();
  await expect(p.locator(".metrics dd").nth(1)).toHaveText("040");
  await expect(queueRow(p, "040")).toContainText("Return verified");
  await button(p, "Confirm entry · 040").click();
  await expect(p.locator(".metrics dd").first()).toHaveText("040");

  await unhold(p, "043");
  await unhold(p, "045");
  await expect(p.locator(".metrics dd").nth(1)).toHaveText("043");
  await button(p, "Confirm entry · 043").click();
  await expect(p.locator(".metrics dd").nth(1)).toHaveText("045");
  await button(p, "Confirm entry · 045").click();
  await expect(p.locator(".metrics dd").first()).toHaveText("045");
  await expect(p.locator(".metrics dd").nth(1)).toHaveText("046");
  await button(p, "Confirm entry · 046").click();
  await expect(p.locator(".metrics dd").first()).toHaveText("046");
  await expect(p.locator(".metrics dd").nth(1)).toHaveText("—");
  await button(p, "Finish Consultation").click();
  await expect(p.locator(".metrics dd").first()).toHaveText("—");
  await expect(p.locator(".metrics dd").nth(1)).toHaveText("—");
  await expect(p.locator("main")).toContainText("No active queue entries");

  await route(p, "visits");
  await expect(queueRow(p, "040")).toContainText("WI-2026-1213-040");
  await expect(queueRow(p, "040")).toContainText("Cash");
  await route(p, "collections");
  await expect(p.locator(".metrics dd").first()).toHaveText("₹40");
});
test("repeated holds preserve call, hold and entry availability without a refresh", async ({
  page: p,
}) => {
  await p.goto(url + "#queue");
  await hold(p, "043");
  await hold(p, "045");
  await unhold(p, "045");
  await unhold(p, "043");

  await expect(p.locator(".metrics dd").nth(1)).toHaveText("045");
  await expect(
    queueRow(p, "045").getByRole("button", { name: "Call token" }),
  ).toBeVisible();
  await expect(
    queueRow(p, "045").getByRole("button", { name: "Hold", exact: true }),
  ).toBeVisible();
  await expect(
    queueRow(p, "043").getByText("Next after current and valid calls"),
  ).toBeVisible();
  await expect(
    queueRow(p, "043").getByRole("button", { name: "Hold", exact: true }),
  ).toBeVisible();

  await button(p, "Confirm entry · 045").click();
  await expect(button(p, "Confirm entry · 043")).toBeEnabled();
  await hold(p, "043");
  await expect(queueRow(p, "043")).toContainText("10:10 AM – 10:40 AM");
  await expect(button(p, "Confirm entry · 046")).toBeEnabled();
  await unhold(p, "043");
  await expect(p.locator(".metrics dd").nth(1)).toHaveText("043");
  await button(p, "Confirm entry · 043").click();
  await expect(p.locator(".metrics dd").first()).toHaveText("043");
  await expect(button(p, "Confirm entry · 046")).toBeEnabled();
});
test("call grace, multiple holds, verified return order and expiry", async ({
  page: p,
}) => {
  await p.goto(url + "#queue");
  const next = p.locator(".metrics dd").nth(1);
  await hold(p, "040");
  await expect(p.locator(".hold-time")).toContainText(
    "10:10 AM – 10:40 AM · 30 min",
  );
  await button(p, "Call token").click();
  await expect(
    queueRow(p, "043").getByRole("button", { name: "Hold", exact: true }),
  ).toHaveCount(0);
  await button(p, "+5 min").click();
  await hold(p, "043");
  await expect(next).toHaveText("045");
  await button(p, "Confirm entry · 045").click();
  const row = (token: string) =>
    p.getByRole("row").filter({ hasText: "Token " + token });
  for (const token of ["043", "040"]) await unhold(p, token);
  await expect(next).toHaveText("043");
  await button(p, "Confirm entry · 043").click();
  await expect(next).toHaveText("040");
  await button(p, "+30 min").click();
  await expect(row("040")).toContainText("Return verified");
  await p.reload();
  await hold(p, "040");
  await route(p, "visits");
  await route(p, "queue");
  await button(p, "+30 min").click();
  await expect(row("040")).toContainText("Expired");
  await expect(p.getByRole("button", { name: /^Unhold ·/ })).toHaveCount(0);
  await button(p, "+1 min").click();
  await route(p, "visits");
  await p.getByRole("searchbox").fill("040");
  await expect(row("040")).toContainText("Cancelled");
  await expect(row("040")).toContainText("Cash");
});
test("breaks, disruptions, stop and capacity remain separate from consultation", async ({
  page: p,
  context,
}) => {
  await p.goto(url + "#queue");
  const scenario = p.getByLabel("Sample disruption"),
    next = p.locator(".metrics dd").nth(1);
  await expect(p.locator(".shift-status")).toContainText("13/30");
  await scenario.selectOption("stopped");
  await expect(next).toHaveText("043");
  await scenario.selectOption("closed");
  await expect(next).toHaveText("—");
  await scenario.selectOption("open");
  await expect(p.locator(".shift-status")).toContainText("Bookings stopped");
  await scenario.selectOption("open");
  await scenario.selectOption("timed");
  await expect(next).toHaveText("—");
  await expect(p.locator(".metrics dd").first()).toHaveText("042");
  await button(p, "+5 min").click();
  await expect(p.locator(".shift-status")).toContainText("5 min remaining");
  await button(p, "+5 min").click();
  await expect(next).toHaveText("043");
  await scenario.selectOption("indefinite");
  await button(p, "+30 min").click();
  await expect(next).toHaveText("—");
  await scenario.selectOption("open");
  await hold(p, "040");
  await context.setOffline(true);
  await expect(
    p.getByRole("button", { name: "Unhold · 040", exact: true }),
  ).toBeDisabled();
  await context.setOffline(false);
  await button(p, "+30 min").click();
  await expect(p.locator(".hold-time")).toContainText("Review required");
  await scenario.selectOption("reduced");
  await expect(p.locator(".shift-status")).toContainText("0/10");
  await route(p, "booking");
  await choose(p);
  await expect(button(p, "Confirm sample booking")).toHaveCount(0);
  await p.locator("summary").click();
  for (const state of [
    "attendance",
    "pending",
    "leave",
    "stale",
    "absent",
    "cutoff",
    "full",
  ]) {
    await p.getByLabel("Availability", { exact: true }).selectOption(state);
    await expect(button(p, "Confirm sample booking")).toHaveCount(0);
  }
  await p.getByLabel("Availability", { exact: true }).selectOption("delay");
  // Three active patients plus the configured delay.
  await expect(p.locator(".desk")).toContainText("30–45");
  await p.getByLabel("Availability", { exact: true }).selectOption("open");
  await expect(p.locator(".desk")).toContainText("15–30");
});
test("changed eligibility during checkout holds fulfilment for reconciliation", async ({
  page: p,
}) => {
  await p.goto(url + "#booking");
  await paid(p);
  await button(p, "Pay Online").click();
  await p.keyboard.press("Escape");
  await route(p, "queue");
  await p.getByLabel("Sample disruption").selectOption("cutoff");
  await route(p, "booking");
  await button(p, "Resume online").click();
  await p.locator("dialog select").selectOption("verified");
  await expect(button(p, "View sample fulfilment")).toBeDisabled();
  await p.keyboard.press("Escape");
  await expect(button(p, "Collect Cash")).toBeDisabled();
});
test("a valid call survives a verified return and paid arrivals cannot jump regular visits", async ({
  page: p,
}) => {
  await p.goto(url + "#queue");
  await hold(p, "040");
  await button(p, "Call token").click();
  await unhold(p, "040");
  const next = p.locator(".metrics dd").nth(1);
  await expect(next).toHaveText("043");
  await button(p, "Confirm entry · 043").click();
  await expect(next).toHaveText("040");
  await route(p, "arrival");
  await p.getByRole("searchbox").fill("027");
  await expect(p.locator(".visit-list")).toContainText("Paid");
  await button(p, "Record arrival").click();
  await route(p, "queue");
  await p
    .getByRole("combobox", { name: "Doctor", exact: true })
    .selectOption("Dr G");
  await expect(next).toHaveText("025");
  await expect(
    p.getByRole("row").filter({ hasText: "Token 025" }),
  ).toContainText("Regular");
});
test("direct hold changes queue counts only, preserves payment and restores the front after handovers", async ({
  page: p,
}) => {
  await p.goto(url + "#queue");
  const metrics = p.locator(".metrics dd");
  const active = p.locator(".visit-list"),
    held = p.locator(".holds");
  await expect(
    queueRow(p, "042").getByText("Hold", { exact: true }),
  ).toHaveCount(0);
  await hold(p, "043");
  await expect(active).not.toContainText("Token 043");
  await expect(held).toContainText("On Hold · 1");
  await expect(held).toContainText("Verified absence");
  await expect(metrics).toHaveText(["042", "045", "2", "0", "1", "1"]);
  await expect(p.locator(".shift-status")).toContainText("13/30");
  await route(p, "overview");
  await expect(metrics).toHaveText(["42", "7", "5", "2 / 3"]);
  await route(p, "visits");
  await p.getByRole("searchbox").fill("PA043");
  await expect(queueRow(p, "043")).toHaveCount(1);
  await expect(queueRow(p, "043")).toContainText("On Hold");
  await expect(queueRow(p, "043")).toContainText("WI-2026-1213-043");
  await route(p, "booking");
  await expect(p.locator(".desk")).toContainText("10–25");
  await route(p, "arrival");
  await p.getByRole("searchbox").fill("046");
  await button(p, "Record arrival").click();
  await route(p, "queue");
  await button(p, "Confirm entry · 045").click();
  await button(p, "Confirm entry · 046").click();
  await expect(metrics.first()).toHaveText("046");
  await button(p, "+5 min").click();
  await expect(held).toContainText("10:40 AM · 25 min");
  await unhold(p, "043");
  await expect(metrics).toHaveText(["046", "043", "1", "0", "1", "0"]);
  await expect(held).toContainText("On Hold · 0");
  await expect(queueRow(p, "043")).toContainText("Token 043");
  await expect(
    queueRow(p, "043").getByRole("button", { name: "Hold", exact: true }),
  ).toBeVisible();
  await expect(p.locator(".shift-status")).toContainText("13/30");
  await button(p, "Confirm entry · 043").click();
  await expect(metrics.first()).toHaveText("043");
  await route(p, "collections");
  await expect(metrics).toHaveText(["₹40", "₹40", "₹20", "₹20"]);
  await queueRow(p, "043").getByRole("button").click();
  await button(p, "Payment receipt").click();
  await expect(p.locator(".printout")).toContainText("WI-2026-1213-043");
});
test("regular deferral, modal cancellation, deadline protection, review and context isolation", async ({
  page: p,
}) => {
  await p.goto(url + "#queue");
  const open = queueRow(p, "046").getByText("Hold", { exact: true });
  await open.click();
  await expect(button(p, "Verified absence")).toBeVisible();
  await p.keyboard.press("Escape");
  await expect(open).toBeFocused();
  await hold(p, "046", "Patient requested deferral");
  await expect(p.locator(".holds")).toContainText("Token 046");
  await expect(p.locator(".metrics dd")).toHaveText([
    "042",
    "043",
    "2",
    "0",
    "1",
    "1",
  ]);
  await expect(
    queueRow(p, "046").getByText("Hold", { exact: true }),
  ).toHaveCount(0);
  const doctor = p.getByRole("combobox", { name: "Doctor", exact: true });
  await doctor.selectOption("Dr G");
  await expect(p.locator(".holds")).not.toContainText("046");
  await hold(p, "025");
  await expect(p.locator(".metrics dd").nth(1)).toHaveText("026");
  await button(p, "+30 min").click();
  await expect(p.locator(".holds")).toContainText("Expired");
  await doctor.selectOption("Dr A");
  await expect(p.locator(".holds")).toContainText("Review required");
  await expect(button(p, "Unhold")).toHaveCount(0);
  await p.getByLabel("Sample facility").selectOption("b");
  await route(p, "queue");
  await expect(p.locator(".desk")).not.toContainText("046");
  await p.getByLabel("Sample identity").selectOption("ADM01");
  await expect(p.locator(".holds")).toHaveCount(0);
});
test("disruption protects held visits and localized controls reflow at double text", async ({
  page: p,
}) => {
  await p.goto(url + "#queue");
  await p.setViewportSize({ width: 320, height: 800 });
  await p.evaluate(() => (document.documentElement.style.fontSize = "200%"));
  await hold(p, "043");
  for (const lang of ["hi", "mr", "en"]) {
    await p.locator("header select").selectOption(lang);
    await expect(p.locator(".held-row button")).toBeVisible();
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
  }
  await p.getByLabel("Sample disruption").selectOption("closed");
  await button(p, "+30 min").click();
  await expect(p.locator(".holds")).toContainText("Review required");
  await expect(p.locator(".shift-status")).toContainText("13/30");
});

test("regular and verified paid bookings join immediately and entry records arrival", async ({
  page: p,
}) => {
  await p.goto(url + "#booking");
  await choose(p, "CARD-P103");
  await button(p, "Confirm sample booking").click();
  await expect(p.locator(".pass")).toContainText("WI-2026-1213-047");
  await expect(p.locator(".pass")).toContainText("Arrival unrecorded");
  await route(p, "queue");
  await expect(queueRow(p, "047")).toContainText("Waiting");
  await expect(queueRow(p, "047")).toContainText("Regular · ₹0");
  await expect(button(p, "Confirm entry · 047")).toHaveCount(0);
  for (const token of ["043", "045", "046"]) {
    await button(p, "Confirm entry · " + token).click();
  }
  await button(p, "Confirm entry · 047").click();
  await expect(queueRow(p, "047")).toContainText("Checked in");

  await route(p, "booking");
  await button(p, "Start another booking").click();
  await paid(p);
  await button(p, "Pay Online").click();
  await p.getByRole("dialog").locator("select").selectOption("verified");
  await button(p, "View sample fulfilment").click();
  await expect(p.locator(".pass")).toContainText("WI-2026-1213-048");
  await expect(p.locator(".pass")).toContainText("Arrival unrecorded");
  await route(p, "queue");
  await expect(queueRow(p, "048")).toContainText("Waiting");
  await expect(queueRow(p, "048")).toContainText("UPI ₹20");
  await expect(
    p.getByRole("button", { name: /Confirm arrival|Record arrival/i }),
  ).toHaveCount(0);
  await button(p, "Confirm entry · 048").click();
  await expect(p.locator(".metrics dd").first()).toHaveText("048");
  await expect(queueRow(p, "048")).toContainText("Checked in");
  await route(p, "visits");
  await p.getByRole("searchbox").fill("047");
  await expect(queueRow(p, "047")).toContainText("Completed");
  await expect(queueRow(p, "047")).toContainText("Documentation pending");
  await p.getByRole("searchbox").fill("048");
  await button(p, "Slips & receipts").click();
  await button(p, "Payment receipt").click();
  await expect(p.locator(".printout")).toContainText("WI-2026-1213-048");
  await expect(p.locator(".printout")).toContainText("UPI · ₹20.00");
});

test("only missed patients remain eligible for verified recovery when all waiting patients are held", async ({
  page: p,
}) => {
  await p.goto(url + "#queue");
  for (const token of ["043", "045", "046"]) await hold(p, token);
  await button(p, "Finish Consultation").click();
  const metrics = p.locator(".metrics dd");
  await expect(metrics).toHaveText(["—", "—", "0", "0", "1", "3"]);
  await expect(p.locator(".shift-status")).toContainText("13/30");
  await expect(button(p, "Verify & recall · 040")).toBeEnabled();
  await expect(p.getByRole("button", { name: /^Confirm entry/ })).toHaveCount(
    0,
  );
});
test("dismissed interrupted payment keeps resume focus across reconnection", async ({
  page: p,
  context,
}) => {
  await p.goto(url + "#booking");
  await paid(p);
  await button(p, "Pay Online").click();
  await context.setOffline(true);
  await expect(p.getByRole("dialog")).toContainText("Connection interrupted");
  await p.keyboard.press("Escape");
  await expect(p.getByRole("dialog")).not.toBeVisible();
  const resume = button(p, "Resume online");
  await expect(resume).toBeDisabled();
  await expect(resume).toBeFocused();
  await p.keyboard.press("Enter");
  await expect(p.getByRole("dialog")).not.toBeVisible();
  await context.setOffline(false);
  await expect(resume).toBeFocused();
  await expect(button(p, "Collect Cash")).toBeDisabled();
});
