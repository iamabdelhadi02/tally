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

  const publicLink = page.getByRole("link", { name: "/f/contact-us" });
  await expect(publicLink).toBeVisible();
  await expect(publicLink).toHaveAttribute("href", "/f/contact-us");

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
  await expect(page.getByRole("button", { name: /save|add/i })).toHaveCount(0);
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

test("a Respondent submits Contact us at its public link and sees only the Thank-you page, newest first", async ({
  page,
}) => {
  // The public link is a different address from the Service, and needs no Account.
  await page.goto("/f/contact-us");
  await expect(page.getByRole("heading", { name: "Contact us" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/f/contact-us");
  await expect(page.getByRole("button", { name: "Sign in" })).toHaveCount(0);
  await expect(page.getByLabel("Password")).toHaveCount(0);

  await page.getByLabel("Your name").fill("Ada Lovelace");
  await page.getByLabel("Your message").fill("Please send the spring catalog.");
  await page.getByLabel("Web search").check();
  await page.getByLabel("Your email").fill("ada@example.com");
  await page.getByRole("button", { name: "Send Submission" }).click();

  // Only the Thank-you page, with the name they typed filled in.
  await expect(page.getByText("Thanks for contacting us, Ada Lovelace!")).toBeVisible();
  await expect(page.getByText("We'll be in touch today!")).toBeVisible();
  await expect(page.getByLabel("Your name")).toHaveCount(0);
  await expect(page.getByLabel("Your message")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Send Submission" })).toHaveCount(0);
  expect(page.url()).not.toBe("http://127.0.0.1:3000/");

  // The Account sees it newest first, above the handed-over Submissions.
  await signIn(page);
  await page.getByRole("link", { name: "Contact us" }).click();
  const items = page.getByRole("list", { name: "Submissions" }).locator(":scope > li");
  await expect(items).toHaveCount(4);
  await expect(items.first()).toContainText("Ada Lovelace");
  await expect(items.first()).toContainText("Please send the spring catalog.");
  await expect(items.first()).toContainText("Web search");
  await expect(items.first()).toContainText("ada@example.com");
  await expect(items.nth(1)).toContainText("Samira Benali");

  // Clean up so the handed-over three are what the next run starts from.
  await items.first().getByRole("button", { name: "Delete" }).click();
  await expect(items).toHaveCount(3);
  await expect(items.first()).toContainText("Samira Benali");
});

test("the Account can delete a Submission without deleting the others", async ({ page }) => {
  await page.goto("/f/contact-us");
  await page.getByLabel("Your name").fill("Grace Hopper");
  await page.getByLabel("Your message").fill("Ahoy from the harbor office.");
  await page.getByLabel("A friend").check();
  await page.getByLabel("Your email").fill("grace@example.com");
  await page.getByRole("button", { name: "Send Submission" }).click();
  await expect(page.getByText("Thanks for contacting us, Grace Hopper!")).toBeVisible();

  await signIn(page);
  await page.getByRole("link", { name: "Contact us" }).click();
  const items = page.getByRole("list", { name: "Submissions" }).locator(":scope > li");
  await expect(items.first()).toContainText("Grace Hopper");

  await items.first().getByRole("button", { name: "Delete" }).click();

  await expect(items).toHaveCount(3);
  await expect(page.getByRole("list", { name: "Submissions" })).not.toContainText("Grace Hopper");
  await expect(items.nth(0)).toContainText("Samira Benali");
  await expect(items.nth(1)).toContainText("Jonas Keller");
  await expect(items.nth(2)).toContainText("Priya Shah");
});

test("the public Form uses the rebuilt Naya look", async ({ page }) => {
  await page.goto("/f/contact-us");
  await expectPearl(page);
  await expectGeist(page);

  const nameBox = await page.getByLabel("Your name").boundingBox();
  expect(nameBox?.height).toBeGreaterThanOrEqual(56);

  const form = page.locator("form");
  expect(await background(form)).toBe("rgb(255, 255, 255)");

  const choice = page.locator("label.choice-card", { hasText: "Web search" });
  const choiceBox = await choice.boundingBox();
  expect(choiceBox?.height).toBeGreaterThanOrEqual(56);
  expect(await background(choice)).toBe("rgb(255, 255, 255)");
});

test("a Submission is refused while a required Question is empty or Email is not an email address", async ({
  page,
}) => {
  await signIn(page);
  await page.getByRole("link", { name: "Contact us" }).click();
  const before = await page
    .getByRole("list", { name: "Submissions" })
    .locator(":scope > li")
    .count();
  await page.getByRole("button", { name: "Sign out" }).click();

  // Required Questions empty: refused, still on the Form, nothing sent.
  await page.goto("/f/contact-us");
  await page.getByRole("button", { name: "Send Submission" }).click();
  await expect(page.getByRole("alert")).toContainText("This Submission was not sent");
  await expect(page.getByText("This question needs an answer.").first()).toBeVisible();
  await expect(page.getByLabel("Your name")).toBeVisible();
  await expect(page.getByText("Thanks for contacting us,")).toHaveCount(0);

  // Email that is not an email address: refused.
  await page.getByLabel("Your name").fill("Ada Lovelace");
  await page.getByLabel("Your message").fill("Please send the spring catalog.");
  await page.getByLabel("Your email").fill("not-an-email");
  await page.getByRole("button", { name: "Send Submission" }).click();
  await expect(page.getByRole("alert")).toContainText("This Submission was not sent");
  await expect(page.getByText("This answer is not an email address.")).toBeVisible();
  expect(page.url()).toContain("/f/contact-us");

  // The answers already typed are still there to fix, not cleared.
  await expect(page.getByLabel("Your name")).toHaveValue("Ada Lovelace");
  await expect(page.getByLabel("Your message")).toHaveValue("Please send the spring catalog.");

  // Neither refused attempt was saved.
  await signIn(page);
  await page.getByRole("link", { name: "Contact us" }).click();
  await expect(page.getByRole("list", { name: "Submissions" }).locator(":scope > li")).toHaveCount(
    before,
  );
});

test("the Service refuses a Single choice that is not exactly one Option, even from a tampered post", async ({
  request,
}) => {
  const headers = { "Content-Type": "application/x-www-form-urlencoded" };
  const valid =
    "q-name=Ada+Lovelace&q-message=Hello&q-email=ada%40example.com";

  const twoOptions = await request.post("/f/contact-us/submit", {
    data: `${valid}&q-heard=A+friend&q-heard=Web+search`,
    headers,
    maxRedirects: 0,
  });
  expect(twoOptions.status()).toBe(303);
  expect(twoOptions.headers()["location"]).toContain("q-heard.choice");

  const notAnOption = await request.post("/f/contact-us/submit", {
    data: `${valid}&q-heard=Carrier+pigeon`,
    headers,
    maxRedirects: 0,
  });
  expect(notAnOption.status()).toBe(303);
  expect(notAnOption.headers()["location"]).toContain("q-heard.choice");

  const emptyRequired = await request.post("/f/contact-us/submit", {
    data: "q-message=Hello&q-email=ada%40example.com",
    headers,
    maxRedirects: 0,
  });
  expect(emptyRequired.status()).toBe(303);
  expect(emptyRequired.headers()["location"]).toContain("q-name.required");

  const badEmail = await request.post("/f/contact-us/submit", {
    data: "q-name=Ada+Lovelace&q-message=Hello&q-email=nope",
    headers,
    maxRedirects: 0,
  });
  expect(badEmail.status()).toBe(303);
  expect(badEmail.headers()["location"]).toContain("q-email.email");
});

test("there is no signup", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("link", { name: /sign up|create account|register/i })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /sign up|create account|register/i })).toHaveCount(0);

  const response = await page.goto("/signup");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("button", { name: /sign up|create account|register/i })).toHaveCount(0);
  await expect(page.getByLabel("Password")).toHaveCount(0);
});
