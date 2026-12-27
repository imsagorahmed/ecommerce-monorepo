import { readFileSync } from "node:fs";
import { type Page, expect, test } from "@playwright/test";

const ADMIN = { email: process.env.E2E_ADMIN_EMAIL ?? "admin@example.com", password: process.env.E2E_ADMIN_PASSWORD ?? "Local-Admin-2026" };
const SHOPPER = { email: "shopper@example.com", password: "Demo-Shopper-1" };

const problems: string[] = [];
test.beforeEach(({ page }) => {
  problems.length = 0;
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => {
    // The browser itself logs every 4xx answer; those are expected in some tests.
    if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) problems.push(m.text());
  });
});
test.afterEach(() => expect(problems).toEqual([]));

async function signIn(page: Page, who: { email: string; password: string }, next = "/") {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((u) => u.pathname === next.split("?")[0]);
}

test("search suggests, filters narrow, and the address bar keeps the state", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("searchbox", { name: "Search products" }).fill("flanel");
  await expect(page.getByRole("search").getByRole("link", { name: /Yellow check flannel shirt/ })).toBeVisible();
  await page.getByRole("searchbox").press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Results for “flanel”");

  await page.goto("/products");
  await page.getByLabel("Highest price in taka").fill("1200");
  await expect(page).toHaveURL(/maxPrice=120000/);
  await page.getByRole("button", { name: /^Polos/ }).click();
  await expect(page).toHaveURL(/category=polos/);
  await expect(page).toHaveURL(/maxPrice=120000/);
  await expect(page.getByRole("article")).toHaveCount(2);
  await page.goBack();
  await expect(page).not.toHaveURL(/category=polos/);
  await expect(page.getByRole("article")).toHaveCount(5);
});

test("a guest cart survives sign-in and becomes an order that can be cancelled", async ({ page }) => {
  await page.goto("/products/long-sleeve-oxford-shirt");
  await page.getByRole("button", { name: "Teal", exact: true }).click();
  await page.getByRole("button", { name: "M", exact: true }).click();
  await page.getByRole("button", { name: "Add to cart" }).click();
  const cart = page.getByRole("dialog", { name: "Your cart" });
  await expect(cart.getByText("Teal, M")).toBeVisible();
  await cart.getByRole("button", { name: "One more" }).click();
  await expect(cart.getByText("৳2,980").first()).toBeVisible();

  await cart.getByRole("link", { name: "Check out" }).click();
  await page.waitForURL(/\/login\?next=%2Fcheckout/);
  await page.getByLabel("Email").fill(SHOPPER.email);
  await page.getByLabel("Password").fill(SHOPPER.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("/checkout");
  await expect(page.getByText("Teal, M, Qty 2")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("guest-cart"))).toContain('"items":[]');

  await page.getByLabel("Coupon code").fill("taka200");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("−৳200")).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: "৳2,780" })).toBeVisible();
  await page.getByRole("button", { name: "Place order" }).click();
  await page.waitForURL(/\/orders\/.+placed=1/);
  await expect(page.getByText("Thank you. We have your order.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cart, 0 items" })).toBeVisible();

  await page.getByRole("button", { name: "Cancel order" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel order" }).click();
  await expect(page.getByText("Cancelled by customer")).toBeVisible();
});

test("tokens stay out of browser storage and one refresh serves many failed requests", async ({ page, context }) => {
  await signIn(page, SHOPPER);
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }) + document.cookie);
  expect(stored).not.toMatch(/eyJ|refresh_token/);
  const cookie = (await context.cookies()).find((c) => c.name === "refresh_token");
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Strict" });

  // Several requests answer 401 together, as when the access token runs out.
  let refreshes = 0;
  const failedOnce = new Set<string>();
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/auth/refresh")) refreshes++;
    else if (/addresses|sessions|cart$/.test(path) && !failedOnce.has(path)) {
      failedOnce.add(path);
      return route.fulfill({ status: 401, json: { error: { code: "UNAUTHENTICATED", message: "x" } } });
    }
    return route.continue();
  });
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Details and security" }).click();
  await expect(page.getByText("House 12, Road 5, Dhanmondi")).toBeVisible();
  await expect(page.getByText("This device")).toBeVisible();
  expect(failedOnce.size).toBeGreaterThanOrEqual(2);
  expect(refreshes).toBe(1);

  await page.unroute("**/api/v1/**");
  // Impatient reloading, at different points of the page's own refresh request.
  for (const wait of [40, 90, 150, 250]) {
    await page.evaluate(() => void setTimeout(() => location.reload()));
    await page.waitForEvent("domcontentloaded");
    await page.waitForTimeout(wait);
  }
  await expect(page.getByText("This device")).toBeVisible();
});

test("two tabs share a session, and signing out ends both", async ({ page, context }) => {
  await signIn(page, SHOPPER, "/orders");
  const second = await context.newPage();
  await Promise.all([page.reload(), second.goto("/orders")]);
  await expect(page.getByText(/^DEMO-/).first()).toBeVisible();
  await expect(second.getByText(/^DEMO-/).first()).toBeVisible();
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await second.waitForURL(/\/login/);
});

test("the sign-in page never sends people to another site", async ({ page }) => {
  await page.goto("/login?next=//evil.example");
  await page.getByLabel("Email").fill(SHOPPER.email);
  await page.getByLabel("Password").fill(SHOPPER.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Shirts, panjabis and winter jackets for men");
  expect(new URL(page.url()).hostname).toBe("localhost");
});

test("customers can't open the admin area", async ({ page }) => {
  await signIn(page, SHOPPER, "/admin");
  await expect(page.getByRole("heading", { name: "This area is for store staff" })).toBeVisible();
});

test("an admin adds a product, sells it, and moves the order along", async ({ page }) => {
  const id = Date.now().toString(36);
  await signIn(page, ADMIN, "/admin");
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await page.getByRole("link", { name: "Products", exact: true }).click();
  await page.getByRole("link", { name: "Add a product" }).click();
  await page.getByRole("button", { name: "Save product" }).click();
  await expect(page.getByText("Some fields need another look.")).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill(`Test lamp ${id}`);
  await expect(page.getByLabel("Web address")).toHaveValue(`test-lamp-${id}`);
  await page.getByLabel("Description").fill("A lamp made by the end-to-end test. </script><b>hi</b>");
  await page.getByLabel("Price in taka").fill("499.50");
  await page.getByLabel("Picture address").fill("/products/check-shirt-indigo.svg");
  await page.getByLabel("What it shows").fill("A desk lamp");
  await page.getByLabel("SKU, row 1").fill(`t-${id}`);
  await page.getByLabel("Stock, row 1").fill("3");
  await page.getByRole("button", { name: "Save product" }).click();
  await expect(page).toHaveURL(/\/admin\/products$/);

  await page.goto(`/products/test-lamp-${id}`);
  await expect(page.getByText("৳499.50").first()).toBeVisible();
  await expect(page.getByText("Only 3 left")).toBeVisible();
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(ld).toMatchObject({ "@type": "Product", offers: { priceCurrency: "BDT", lowPrice: 499.5 } });

  await page.getByRole("button", { name: "Add to cart" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Check out" }).click();
  await page.waitForURL("/checkout");
  const newAddress = page.getByLabel("Full name");
  await expect(newAddress.or(page.getByRole("radio").first())).toBeVisible();
  if (await newAddress.isVisible()) {
    await page.getByLabel("Full name").fill("Store Owner");
    await page.getByLabel("Mobile number").fill("12345");
    await page.getByLabel("House, road and area").fill("House 1, Road 1, Banani");
    await page.getByLabel("City or district").fill("Dhaka");
    await page.getByLabel("Postcode").fill("1213");
    await page.getByRole("button", { name: "Save address" }).click();
    await expect(page.getByText(/Enter a Bangladeshi mobile number/)).toBeVisible();
    await page.getByLabel("Mobile number").fill("01812345678");
    await page.getByRole("button", { name: "Save address" }).click();
  }
  await page.getByRole("button", { name: "Place order" }).click();
  await page.waitForURL(/\/orders\/.+placed=1/);
  const orderId = new URL(page.url()).pathname.split("/").pop();
  await page.goto(`/admin/orders/${orderId}`);
  for (const [action, now] of [["Confirm order", "Confirmed"], ["Mark as shipped", "On its way"], ["Mark as delivered and paid", "Delivered"]] as const) {
    await page.getByRole("button", { name: action }).click();
    await expect(page.locator("main ol > li").filter({ hasText: now })).toBeVisible();
  }
  await expect(page.getByText("Cash on delivery, paid")).toBeVisible();

  await page.goto(`/products/test-lamp-${id}`);
  await page.getByRole("button", { name: "4 stars" }).click();
  await page.getByLabel("In a few words").fill("Works");
  await page.getByLabel("Your review").fill("The test ordered it and it arrived.");
  await page.getByRole("button", { name: "Publish review" }).click();
  await expect(page.getByText("The test ordered it and it arrived.")).toBeVisible();

  await page.goto("/admin/products");
  await page.getByLabel("Find a product").fill(id);
  await page.getByRole("link", { name: `Test lamp ${id}` }).click();
  await expect(page.getByLabel("Stock, row 1")).toHaveValue("2");
  await page.getByLabel("Visible in the shop").uncheck();
  await page.getByRole("button", { name: "Save product" }).click();
  await expect(page.getByText("Hidden").first()).toBeVisible();
});

test("every admin page opens", async ({ page }) => {
  await signIn(page, ADMIN, "/admin");
  for (const name of ["Orders", "Categories", "Coupons", "People", "Reviews", "Activity log"]) {
    await page.getByRole("link", { name, exact: true }).click();
    await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
    await expect(page.locator("main table, main ul").first()).toBeVisible();
  }
});

test("a new customer registers, confirms by email and resets a password", async ({ page }) => {
  const log = process.env.E2E_API_LOG;
  test.skip(!log, "Set E2E_API_LOG to the API's log file to read the emails it prints");
  const email = `e2e-${Date.now()}@example.com`;
  const link = async (path: string) => {
    let url = "";
    await expect.poll(() => (url = readFileSync(log!, "utf8").match(new RegExp(`/${path}#token=[\\w-]{43}`, "g"))?.at(-1) ?? "")).not.toBe("");
    return url;
  };
  await page.goto("/register");
  await page.getByLabel("Your name").fill("New Person");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Use at least 10 characters" })).toBeVisible();
  await page.getByLabel("Password").fill("First-Password-1");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText(/We've sent an email to/)).toBeVisible();
  await page.goto(await link("verify-email"));
  await expect(page).not.toHaveURL(/token/);
  await page.getByLabel("Password").fill("First-Password-1");
  await page.getByRole("button", { name: "Confirm and sign in" }).click();
  await expect(page.getByRole("button", { name: "Your account" })).toBeVisible();

  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a reset link" }).click();
  await expect(page.getByText(/a reset link is on its way/)).toBeVisible();
  await page.goto(await link("reset-password"));
  await page.getByLabel("New password").fill("Second-Password-2");
  await page.getByRole("button", { name: "Change password" }).click();
  await page.waitForURL(/\/login/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("Second-Password-2");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("button", { name: "Your account" })).toBeVisible();
});
