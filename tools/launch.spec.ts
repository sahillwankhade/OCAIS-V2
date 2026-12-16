import { test, expect } from "@playwright/test";
test("scoped launch metadata, network-only navigation and isolated offline response", async ({
  page,
  context,
  request,
}, info) => {
  const scope = "/" + info.project.name;
  await page.goto(scope);
  const icon = await page
    .locator('link[rel="icon"]')
    .first()
    .getAttribute("href");
  expect(icon).toMatch(/\/(icon\.svg|ocais-192\.png)/);
  expect((await request.get(icon!)).status()).toBe(200);
  await expect(page.locator("link[rel=manifest]")).toHaveAttribute(
    "href",
    /manifest.webmanifest/,
  );
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({
    id: scope,
    start_url: scope,
    scope,
    display: "standalone",
  });
  for (const size of [192, 512]) {
    const icon = manifest.icons.find(
      (icon: { sizes: string }) => icon.sizes === size + "x" + size,
    );
    const raw = await (await request.get(icon.src)).body();
    expect([raw.readUInt32BE(16), raw.readUInt32BE(20)]).toEqual([size, size]);
  }
  if (["scan", "display"].includes(info.project.name)) {
    expect(
      await page.evaluate(() =>
        navigator.serviceWorker.getRegistrations().then((r) => r.length),
      ),
    ).toBe(0);
    return;
  }
  await expect
    .poll(() =>
      page.evaluate(
        async () =>
          (await navigator.serviceWorker.getRegistration(location.href))?.active
            ?.state,
      ),
    )
    .toBe("activated");
  expect(
    await page.evaluate(async () =>
      (await navigator.serviceWorker.getRegistrations()).map(
        (r) => new URL(r.scope).pathname,
      ),
    ),
  ).toEqual([scope]);
  expect(
    await page.evaluate(async () =>
      Promise.all(
        ["/login", "/api/auth", "/dashboard", "/preview"].map(
          async (path) =>
            !!(await navigator.serviceWorker.getRegistration(path)),
        ),
      ),
    ),
  ).toEqual([false, false, false, false]);
  await context.setOffline(true);
  const response = await page.reload();
  expect(response?.status()).toBe(503);
  expect(response?.fromServiceWorker()).toBe(true);
  expect(response?.headers()["cache-control"]).toBe("no-store");
  await expect(page.locator("main p[lang=mr]")).toContainText("इंटरनेट");
  await expect(page.locator("main p[lang=hi]")).toContainText("इंटरनेट");
  await expect(page.locator("a [lang=hi]")).toContainText("फिर प्रयास");
  await expect(page.locator("a [lang=mr]")).toContainText("पुन्हा प्रयत्न");
  expect(await page.evaluate(() => caches.keys())).toEqual([]);
  await context.setOffline(false);
  await page.getByRole("link", { name: /Retry/ }).click();
  await expect(page.locator("main")).toBeVisible();
  await expect(page.locator("title")).not.toHaveText("OCAIS · Offline");
});
