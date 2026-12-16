import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
const list = ["patient", "hospital", "admin", "scan", "display"];
const url = (key: string) =>
  "http://127.0.0.1:" + (4317 + list.indexOf(key)) + "/preview";
async function layout(p: Page, name: string) {
  const over = await p.evaluate(async () => {
    await document.fonts.ready;
    const clipped = [
      ...document.querySelectorAll(
        "button,summary,select,h1,h2,td,strong,nav a,main label",
      ),
    ]
      .filter((n) => n.clientWidth && n.scrollWidth > n.clientWidth + 3)
      .map((n) => n.outerHTML.slice(0, 95));
    for (const n of document.querySelectorAll(".board article strong")) {
      const box = n.getBoundingClientRect(),
        cell = n.parentElement!.getBoundingClientRect();
      if (box.left < cell.left - 1 || box.right > cell.right + 1)
        clipped.push("token outside its column");
    }
    if (document.documentElement.scrollWidth > innerWidth)
      clipped.push("document");
    return clipped.slice(0, 5);
  });
  expect.soft(over, name).toEqual([]);
}
async function audit(p: Page) {
  await p.evaluate(
    readFileSync(require.resolve("axe-core/axe.min.js"), "utf8"),
  );
  const issues = await p.evaluate(async () =>
    (
      await (window as unknown as { axe: typeof import("axe-core") }).axe.run(
        document,
        {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
          },
        },
      )
    ).violations.map((v) => [v.id, v.nodes[0].target]),
  );
  expect.soft(issues).toEqual([]);
}
for (const portal of list) {
  test(portal + " localized text reflow and contrast", async ({ page: p }) => {
    await p.setViewportSize({ width: 320, height: 800 });
    await p.goto(url(portal));
    await expect(p.locator("main")).toBeVisible();
    await p.evaluate(() => (document.documentElement.style.fontSize = "200%"));
    for (const [i, locale] of ["en", "hi", "mr"].entries()) {
      const picker = p.locator("header select").first();
      await expect(picker).toBeEnabled();
      await picker.selectOption({ index: i });
      await expect(p.locator("html")).toHaveAttribute("lang", locale);
      await expect(picker.locator("option").nth(i)).toHaveAttribute(
        "lang",
        locale,
      );
      await layout(p, portal + " " + locale);
      if (locale === "mr") await audit(p);
    }
    await p.emulateMedia({ forcedColors: "active" });
    await layout(p, "forced colors");
  });
  test(portal + " reading controls, focus and reload", async ({ page: p }) => {
    await p.setViewportSize({ width: 360, height: 800 });
    const patient = portal === "patient";
    await p.goto(url(portal) + (patient ? "#preferences" : ""));
    const trigger = p.locator("header button[aria-haspopup=dialog]").first();
    if (!patient) {
      await trigger.focus();
      await p.keyboard.press("Enter");
      await expect(p.getByRole("dialog")).toBeVisible();
      await p.getByRole("radio", { name: "150%" }).check();
    } else
      await p
        .locator("main .preferences select[name=scale]")
        .selectOption("150");
    await p.locator("input[name=senior]").check();
    await p.locator("input[name=low]").check();
    await layout(p, "settings");
    const motion = await p
      .locator(".oc button:visible, .oc a:visible")
      .first()
      .evaluate((node) => {
        const style = getComputedStyle(node);
        return [style.animationName, style.transitionDuration];
      });
    expect(motion).toEqual(["none", "0s"]);
    if (!patient) {
      await p.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
    }
    await p.reload();
    if (patient)
      await expect(p.locator(".oc")).toHaveAttribute("data-low", "true");
    else {
      await expect(p.locator("html")).toHaveAttribute("data-reading", "150");
      await expect(p.locator("html")).toHaveAttribute("data-economy", "true");
      await expect(trigger).toContainText("Senior Citizen Mode");
      await expect(trigger).toContainText("Low data");
      await trigger.click();
      await p.locator("input[name=senior]").uncheck();
      await p.locator("input[name=low]").uncheck();
      await p.getByRole("radio", { name: "100%" }).check();
      await expect(p.locator("html")).toHaveAttribute("data-economy", "false");
      await expect(p.locator("html")).toHaveAttribute("data-comfort", "false");
      await expect(p.locator("html")).toHaveAttribute("data-reading", "100");
      await p.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
    }
    await layout(p, "saved scale");
    const small = await p
      .locator("button:visible, select:visible, summary:visible,nav a:visible")
      .evaluateAll((nodes) =>
        nodes
          .filter(
            (n) =>
              n.getBoundingClientRect().height < 48 ||
              n.getBoundingClientRect().width < 48,
          )
          .map((n) => n.outerHTML.slice(0, 80)),
      );
    expect(small).toEqual([]);
  });
}
test("registration and finance use localized labels without changing the draft", async ({
  page: p,
}) => {
  await p.goto(url("admin"));
  await p.locator("header select").first().selectOption("हिन्दी");
  await p.getByRole("navigation").getByText("अस्पताल").click();
  await p.getByRole("button", { name: "शाखा पंजीकरण" }).click();
  await p.getByLabel("आधिकारिक नाम").fill("Sample");
  await p.locator("header select").first().selectOption("मराठी");
  await expect(p.getByLabel("अधिकृत नाव")).toHaveValue("Sample");
  for (let i = 0; i < 6; i++)
    await p.getByRole("button", { name: "पुढे" }).click();
  await expect(p.getByRole("alert")).toContainText("मालकीचा प्रकार");
  await p.getByRole("navigation").getByText("वित्त").click();
  await expect(p.getByRole("columnheader", { name: "ताळमेळ" })).toBeVisible();
  await expect(p.getByText(/प्राधान्य/).first()).toBeVisible();
  await p.getByRole("navigation").getByText("आढावा").click();
  await expect(p.locator("main h2").last()).toHaveText(/[\u0966-\u096f]/);
  await p.getByRole("navigation").getByText("विश्लेषण").click();
  const peak = p.locator("tr", { hasText: "सर्वाधिक गर्दीची वेळ IST" });
  await expect(peak.locator("td").nth(1)).toHaveText(/[\u0966-\u096f]/);
});
