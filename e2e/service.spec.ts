import { expect, test, type Locator, type Page } from "@playwright/test";

const account = {
  email: "reviewer@tally.test",
  password: "pearl-review",
};

test.beforeEach(async ({ context }) => {
  await context.clearCookies();
});

async function signIn(page: Page) {
  await page.goto("/");
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("the seeded Account can sign in, and a wrong password is refused", async ({ page }) => {
  await page.goto("/");

  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.locator("form").getByRole("alert")).toHaveText("Wrong password.");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Forms" })).toHaveCount(0);

  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByRole("heading", { name: "Forms" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in" })).toHaveCount(0);
});

test("the Form list shows Contact us", async ({ page }) => {
  await signIn(page);

  const list = page.getByRole("list", { name: "Form list" });
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list.getByRole("link", { name: "Contact us" })).toBeVisible();
  await expect(page.getByRole("link", { name: /new form|create/i })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /new form|create|delete/i })).toHaveCount(0);
});

test("opening Contact us shows the Questions in order", async ({ page }) => {
  await signIn(page);
  await page.getByRole("link", { name: "Contact us" }).click();

  await expect(page.getByRole("heading", { name: "Contact us" })).toBeVisible();

  const questions = page.getByRole("list", { name: "Questions" });
  const items = questions.locator(":scope > li");
  await expect(items).toHaveCount(4);

  await expect(items.nth(0).getByText("Your name", { exact: true })).toBeVisible();
  await expect(items.nth(0).getByText("Short text", { exact: true })).toBeVisible();
  await expect(items.nth(0).getByText("Required", { exact: true })).toBeVisible();

  await expect(items.nth(1).getByText("Your message", { exact: true })).toBeVisible();
  await expect(items.nth(1).getByText("Long text", { exact: true })).toBeVisible();
  await expect(items.nth(1).getByText("Required", { exact: true })).toBeVisible();

  await expect(items.nth(2).getByText("How you heard about us", { exact: true })).toBeVisible();
  await expect(items.nth(2).getByText("Single choice", { exact: true })).toBeVisible();
  await expect(items.nth(2).getByText("Not required", { exact: true })).toBeVisible();
  await expect(items.nth(2).getByRole("list", { name: "Options" }).getByRole("listitem")).toHaveText([
    "A friend",
    "Web search",
    "Social media",
  ]);

  await expect(items.nth(3).getByText("Your email", { exact: true })).toBeVisible();
  await expect(items.nth(3).getByText("Email", { exact: true })).toBeVisible();
  await expect(items.nth(3).getByText("Required", { exact: true })).toBeVisible();

  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /delete|save|add/i })).toHaveCount(0);
});

test("the Thank-you page mentions the name Question", async ({ page }) => {
  await signIn(page);
  await page.getByRole("link", { name: "Contact us" }).click();

  const thanks = page.getByRole("region", { name: "Thank-you page" });
  await expect(thanks).toContainText("Thanks for contacting us, Your name!");
  await expect(thanks).toContainText("We'll be in touch today!");
});

test("three Submissions are listed newest first", async ({ page }) => {
  await signIn(page);
  await page.getByRole("link", { name: "Contact us" }).click();

  const items = page.getByRole("list", { name: "Submissions" }).locator(":scope > li");
  await expect(items).toHaveCount(3);

  const expected = [
    [
      ["Your name", "Samira Benali"],
      ["Your message", "We would like a quote for the spring catalog."],
      ["How you heard about us", "Social media"],
      ["Your email", "samira@example.com"],
    ],
    [
      ["Your name", "Jonas Keller"],
      ["Your message", "Can you call me tomorrow morning?"],
      ["How you heard about us", "Web search"],
      ["Your email", "jonas@example.com"],
    ],
    [
      ["Your name", "Priya Shah"],
      ["Your message", "I found a typo on the pricing section."],
      ["How you heard about us", "A friend"],
      ["Your email", "priya@example.com"],
    ],
  ];

  for (const [index, pairs] of expected.entries()) {
    for (const [prompt, answer] of pairs) {
      await expect(items.nth(index)).toContainText(prompt);
      await expect(items.nth(index)).toContainText(answer);
    }
  }
});

test("these screens use the rebuilt Naya look", async ({ page }) => {
  await page.goto("/");
  await expectPearl(page);
  await expectGeist(page);

  const emailBox = await page.getByLabel("Email").boundingBox();
  expect(emailBox?.height).toBeGreaterThanOrEqual(56);
  expect(await background(page.locator("form"))).toBe("rgb(255, 255, 255)");

  await signIn(page);
  await expectPearl(page);
  await expectGeist(page);
  expect(await background(page.getByRole("link", { name: "Contact us" }))).toBe("rgb(255, 255, 255)");

  await page.getByRole("link", { name: "Contact us" }).click();
  await expectPearl(page);
  await expectGeist(page);

  const choice = page.getByRole("list", { name: "Options" }).getByRole("listitem").first();
  const choiceBox = await choice.boundingBox();
  expect(choiceBox?.height).toBeGreaterThanOrEqual(56);
  expect(await background(choice)).toBe("rgb(255, 255, 255)");
});

async function expectPearl(page: Page) {
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
    .toBe("rgb(243, 238, 230)");
}

async function expectGeist(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(async () => {
        await document.fonts.ready;
        return getComputedStyle(document.body).fontFamily.toLowerCase();
      }),
    )
    .toContain("geist");
}

async function background(locator: Locator) {
  return locator.evaluate((element) => getComputedStyle(element).backgroundColor);
}

test("there is no signup", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("link", { name: /sign up|create account|register/i })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /sign up|create account|register/i })).toHaveCount(0);

  const response = await page.goto("/signup");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("button", { name: /sign up|create account|register/i })).toHaveCount(0);
  await expect(page.getByLabel("Password")).toHaveCount(0);
});
