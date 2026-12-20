import { expect, test } from "@playwright/test";

const number = "+15550100123";
const phoneLabel = { name: "Mobile number", exact: true };

test.describe("Patient sign-in with intercepted responses only", () => {
  test.use({ viewport: { width: 360, height: 800 }, serviceWorkers: "block" });

  test("guards a slow request, validates OTP and preserves a rejected registration", async ({
    page,
  }) => {
    const actions: string[] = [];
    let registration: unknown;
    let release!: () => void;
    const waiting = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/api/auth**", async (route) => {
      const body = route.request().postDataJSON();
      const { action } = body;
      if (action === "register") registration = body;
      actions.push(action);
      if (action === "request-otp") {
        await waiting;
        return route.fulfill({ json: { next: "otp" } });
      }
      if (action === "verify-otp")
        return route.fulfill({ json: { next: "profile" } });
      return route.fulfill({
        status: 409,
        json: {
          error:
            "We could not create this profile. Contact the hospital if you have an existing record.",
        },
      });
    });
    await page.goto("/login");
    const phone = page.getByRole("textbox", phoneLabel);
    const send = page.getByRole("button", { name: "Send code" });
    await phone.fill(number);
    await expect(send).toBeEnabled();
    await send.evaluate((button: HTMLButtonElement) => {
      button.click();
      button.click();
    });
    await expect(page.locator("form")).toHaveAttribute("aria-busy", "true");
    await expect(phone).toBeDisabled();
    release();
    await expect(
      page.getByRole("heading", { name: "Check your messages" }),
    ).toBeFocused();
    await expect(page.getByRole("button", { name: /Resend/ })).toBeDisabled();
    await expect(page.getByText(number, { exact: false })).toHaveCount(0);
    const otp = page.getByLabel("Six-digit code");
    await otp.fill("1234");
    await otp.press("Enter");
    await expect(otp).toBeFocused();
    expect(actions).toEqual(["request-otp"]);
    await otp.fill("123456");
    await otp.press("Enter");
    await expect(
      page.getByRole("heading", { name: "Set up your patient profile" }),
    ).toBeFocused();
    await expect(page.getByRole("link", { name: "Privacy" })).toHaveAttribute(
      "href",
      "/#privacy",
    );
    await expect(
      page.locator("option").filter({ hasText: "Prefer not to say" }),
    ).toBeEnabled();
    await page.getByLabel("Full name").fill("Synthetic patient");
    await page.getByLabel("Age", { exact: true }).fill("126");
    await page.getByLabel("Gender").selectOption("PREFER_NOT_TO_SAY");
    await page.getByRole("button", { name: "Create profile" }).click();
    expect(actions).toEqual(["request-otp", "verify-otp"]);
    await page.getByLabel("Age", { exact: true }).fill("65");
    await page.getByRole("button", { name: "Create profile" }).click();
    expect(actions).toEqual(["request-otp", "verify-otp"]);
    await page.getByRole("checkbox", { name: "I have read the privacy notice." }).check();
    await page.getByRole("button", { name: "Create profile" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "Contact the hospital",
    );
    await expect(page.getByLabel("Full name")).toHaveValue("Synthetic patient");
    expect(actions).toEqual(["request-otp", "verify-otp", "register"]);
    expect(registration).toMatchObject({ gender: "PREFER_NOT_TO_SAY", acknowledged: true });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });

  test("only resumes allowlisted care destinations after a dashboard response", async ({
    page,
  }) => {
    await page.route("**/api/auth**", (route) =>
      route.fulfill({
        json: {
          next:
            route.request().postDataJSON().action === "request-otp"
              ? "otp"
              : "dashboard",
        },
      }),
    );
    await page.route("**/dashboard", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: "Synthetic destination",
      }),
    );
    for (const intent of [
      "find",
      "hospitals",
      "doctors",
      "//invalid.example",
    ]) {
      await page.goto("/login?intent=" + encodeURIComponent(intent));
      const phone = page.getByRole("textbox", phoneLabel);
      await phone.fill(number);
      await phone.press("Enter");
      const otp = page.getByLabel("Six-digit code");
      await otp.fill("123456");
      await otp.press("Enter");
      await expect(page).toHaveURL(
        "/dashboard" + (intent.startsWith("/") ? "" : "#" + intent),
      );
    }
  });

  test("shows expiry, preserves phone after failure and clears challenges on restart", async ({
    page,
  }) => {
    let attempts = 0;
    await page.route("**/api/auth**", (route) =>
      ++attempts === 1
        ? route.abort("timedout")
        : route.fulfill({ json: { next: "otp" } }),
    );
    await page.goto("/login?expired=1");
    await expect(
      page.getByText("Your session ended. Sign in again to continue."),
    ).toBeVisible();
    const phone = page.getByRole("textbox", phoneLabel);
    await phone.fill(number);
    await phone.press("Enter");
    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "Try again",
    );
    await expect(phone).toHaveValue(number);
    await phone.press("Enter");
    await page.getByLabel("Six-digit code").fill("123456");
    await page.getByRole("button", { name: "Change mobile number" }).click();
    await expect(phone).toHaveValue(number);
    await page.reload();
    await expect(phone).toHaveValue("");
    expect(attempts).toBe(2);
    const storage = await page.evaluate(() =>
      JSON.stringify([localStorage, sessionStorage, location.href]),
    );
    expect(storage).not.toContain(number);
    expect(storage).not.toContain("123456");
  });

  test("a pending sign-in is never replayed by a new tab or a refresh", async ({
    page,
    context,
  }) => {
    let calls = 0;
    let release!: () => void;
    const waiting = new Promise<void>((resolve) => {
      release = resolve;
    });
    await context.route("**/api/auth**", async (route) => {
      calls += 1;
      await waiting;
      await route.abort();
    });
    await page.goto("/login");
    const phone = page.getByRole("textbox", phoneLabel);
    await phone.fill(number);
    await phone.press("Enter");
    await expect.poll(() => calls).toBe(1);
    await expect(
      page.getByRole("button", { name: "Please wait…" }),
    ).toBeDisabled();
    const other = await context.newPage();
    await other.goto("/login");
    await expect(other.getByRole("textbox", phoneLabel)).toHaveValue("");
    await page.reload();
    release();
    await expect(phone).toBeEnabled();
    await expect(phone).toHaveValue("");
    await other.getByRole("combobox", { name: "Language" }).selectOption("hi");
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    expect(calls).toBe(1);
  });

  test("retains staffed recovery boundaries at 320px and re-localizes an invalid phone notice", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 760 });
    await page.route("**/api/auth**", (route) =>
      route.fulfill({
        status: 400,
        json: { error: "Enter a valid mobile number." },
      }),
    );
    await page.goto("/login");
    const phone = page.getByRole("textbox", phoneLabel);
    await phone.fill("123");
    await phone.press("Enter");
    await expect(phone).toHaveAccessibleDescription(
      /Enter a valid mobile number/,
    );
    await page.getByRole("combobox", { name: "Language" }).selectOption("hi");
    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "मोबाइल नंबर",
    );
    await page.getByRole("combobox", { name: "भाषा" }).selectOption("mr");
    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "मोबाईल क्रमांक",
    );
    await page
      .getByRole("button", { name: "खाते परत मिळवण्यासाठी मदत घ्या" })
      .click();
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
    await expect(page.locator("input[name=invitation]")).toHaveAttribute(
      "type",
      "password",
    );
    await expect(page.locator("input[name=reference]")).toBeEmpty();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
});
