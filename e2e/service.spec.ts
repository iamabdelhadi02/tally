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
  // A Sign out click immediately followed by a goto can lose its POST to
  // the navigation that replaces it (slowest on a cold dev server), leaving
  // the session valid. Already signed in is the state callers want, so only
  // fill credentials when actually signed out.
  if (await page.getByRole("button", { name: "Sign out" }).isVisible()) return;
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function fillContactUs(
  page: Page,
  answers: { name: string; message: string; email: string; option?: string },
) {
  await page.getByLabel("Your name").fill(answers.name);
  await page.getByLabel("Your message").fill(answers.message);
  if (answers.option) await page.getByLabel(answers.option).check();
  await page.getByLabel("Your email").fill(answers.email);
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

test("the Form list shows Contact us, with Create as the primary action", async ({ page }) => {
  await signIn(page);

  const list = page.getByRole("list", { name: "Form list" });
  // Forms created by later tests in this file persist, so assert
  // Contact us is there rather than an absolute count.
  await expect(list.getByRole("link", { name: "Contact us" })).toBeVisible();
  const create = page.getByRole("link", { name: "Create a Form" });
  await expect(create).toBeVisible();
  await expect(create).toHaveAttribute("href", "/forms/new");
  const createBox = await create.boundingBox();
  expect(createBox?.height).toBeGreaterThanOrEqual(44);
  expect(await background(create)).toBe("rgb(28, 25, 23)");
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

  await expect(items.nth(0).getByText("Short text", { exact: true })).toBeVisible();
  await expect(items.nth(0).getByText("Required", { exact: true })).toBeVisible();

  await expect(items.nth(1).getByText("Long text", { exact: true })).toBeVisible();
  await expect(items.nth(1).getByText("Required", { exact: true })).toBeVisible();

  await expect(items.nth(2).getByText("Single choice", { exact: true })).toBeVisible();
  await expect(items.nth(2).getByText("Not required", { exact: true })).toBeVisible();
  const seededOptions = items.nth(2).getByRole("list", { name: "Options" }).getByRole("listitem");
  await expect(seededOptions).toHaveCount(3);
  for (const [index, label] of ["A friend", "Web search", "Social media"].entries()) {
    await expect(seededOptions.nth(index).getByLabel(/Option label/)).toHaveValue(label);
  }

  await expect(items.nth(3).getByText("Email", { exact: true })).toBeVisible();
  await expect(items.nth(3).getByText("Required", { exact: true })).toBeVisible();

  // Every prompt is editable in place on the same Form.
  await expect(items.nth(0).getByLabel(/Question prompt/)).toHaveValue("Your name");
  await expect(items.nth(1).getByLabel(/Question prompt/)).toHaveValue("Your message");
  await expect(items.nth(2).getByLabel(/Question prompt/)).toHaveValue("How you heard about us");
  await expect(items.nth(3).getByLabel(/Question prompt/)).toHaveValue("Your email");
  await expect(page.getByRole("button", { name: "Add Short text question" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add Long text question" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add Single choice question" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add Email question" })).toBeVisible();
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

test("these screens use the editorial look", async ({ page }) => {
  await page.goto("/");
  await expectPearl(page);
  await expectGeist(page);

  const emailBox = await page.getByLabel("Email").boundingBox();
  expect(emailBox?.height).toBeGreaterThanOrEqual(48);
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
  expect(choiceBox?.height).toBeGreaterThanOrEqual(48);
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

  await fillContactUs(page, {
    name: "Ada Lovelace",
    message: "Please send the spring catalog.",
    email: "ada@example.com",
    option: "Web search",
  });
  await page.getByRole("button", { name: "Send response" }).click();

  // Only the Thank-you page, with the name they typed filled in.
  await expect(page.getByText("Thanks for contacting us, Ada Lovelace!")).toBeVisible();
  await expect(page.getByText("We'll be in touch today!")).toBeVisible();
  await expect(page.getByLabel("Your name")).toHaveCount(0);
  await expect(page.getByLabel("Your message")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Send response" })).toHaveCount(0);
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
  await fillContactUs(page, {
    name: "Grace Hopper",
    message: "Ahoy from the harbor office.",
    email: "grace@example.com",
    option: "A friend",
  });
  await page.getByRole("button", { name: "Send response" }).click();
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

test("the public Form uses the editorial look", async ({ page }) => {
  await page.goto("/f/contact-us");
  await expectPearl(page);
  await expectGeist(page);

  const nameBox = await page.getByLabel("Your name").boundingBox();
  expect(nameBox?.height).toBeGreaterThanOrEqual(56);

  const form = page.locator("form");
  expect(await background(form)).toBe("rgb(255, 255, 255)");

  const choice = page.locator("label.choice-card", { hasText: "Web search" });
  const choiceBox = await choice.boundingBox();
  expect(choiceBox?.height).toBeGreaterThanOrEqual(48);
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
  await page.getByRole("button", { name: "Send response" }).click();
  await expect(page.getByRole("alert")).toContainText("Your response wasn’t sent");
  await expect(page.getByText("This question needs an answer.").first()).toBeVisible();
  await expect(page.getByLabel("Your name")).toBeVisible();
  await expect(page.getByText("Thanks for contacting us,")).toHaveCount(0);

  // Email that is not an email address: refused.
  await fillContactUs(page, {
    name: "Ada Lovelace",
    message: "Please send the spring catalog.",
    email: "not-an-email",
  });
  await page.getByRole("button", { name: "Send response" }).click();
  await expect(page.getByRole("alert")).toContainText("Your response wasn’t sent");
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
  });
  expect(twoOptions.url()).toContain("/f/contact-us");
  expect(await twoOptions.text()).toContain("Choose exactly one option.");

  const notAnOption = await request.post("/f/contact-us/submit", {
    data: `${valid}&q-heard=Carrier+pigeon`,
    headers,
  });
  expect(await notAnOption.text()).toContain("Choose exactly one option.");

  const emptyRequired = await request.post("/f/contact-us/submit", {
    data: "q-message=Hello&q-email=ada%40example.com",
    headers,
  });
  expect(await emptyRequired.text()).toContain("This question needs an answer.");

  const badEmail = await request.post("/f/contact-us/submit", {
    data: "q-name=Ada+Lovelace&q-message=Hello&q-email=nope",
    headers,
  });
  expect(await badEmail.text()).toContain("This answer is not an email address.");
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

test("the Account creates a Form with text and email Questions, edits it in place, and a Respondent gets the fixed sentence", async ({
  page,
}) => {
  const stamp = Date.now();
  const title = `Weekend feedback ${stamp}`;
  const renamed = `Weekend feedback updated ${stamp}`;

  await signIn(page);
  const listBefore = await page
    .getByRole("list", { name: "Form list" })
    .getByRole("listitem")
    .count();

  await page.getByRole("link", { name: "Create a Form" }).click();
  await expect(page).toHaveURL(/\/forms\/new$/);

  // A Form without a title cannot be saved, and nothing is created.
  await page.getByRole("button", { name: "Save Form" }).click();
  await expect(page.getByRole("alert")).toContainText("A Form needs a title.");
  await page.getByRole("link", { name: "Forms" }).click();
  await expect(page.getByRole("list", { name: "Form list" }).getByRole("listitem")).toHaveCount(
    listBefore,
  );
  await page.getByRole("link", { name: "Create a Form" }).click();

  await page.getByLabel("Form title").fill(title);
  await page.getByRole("button", { name: "Save Form" }).click();

  // Saved at once: the editor shows the same Form and its public link.
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  const publicHref = await page.locator("a.public-link").getAttribute("href");
  expect(publicHref).toMatch(/^\/f\/form-/);

  await page.getByRole("button", { name: "Add Short text question" }).click();
  await page.getByRole("button", { name: "Add Long text question" }).click();
  await page.getByRole("button", { name: "Add Email question" }).click();
  await expect(page.getByRole("button", { name: "Add Single choice question" })).toBeVisible();

  const items = page.getByRole("list", { name: "Questions" }).locator(":scope > li");
  await expect(items).toHaveCount(3);
  await expect(items.nth(0).getByText("Short text", { exact: true })).toBeVisible();
  await expect(items.nth(1).getByText("Long text", { exact: true })).toBeVisible();
  await expect(items.nth(2).getByText("Email", { exact: true })).toBeVisible();

  // Edit each prompt in place.
  const prompts = ["Your nickname", "Tell us more", "Your email address"];
  for (const [index, prompt] of prompts.entries()) {
    await items.nth(index).getByLabel(/Question prompt/).fill(prompt);
    await items.nth(index).getByRole("button", { name: "Save prompt" }).click();
    await expect(items.nth(index).getByLabel(/Question prompt/)).toHaveValue(prompt);
  }

  // Opening the row later edits that same Form: rename, no copy made.
  await page.getByRole("link", { name: "Forms" }).click();
  await expect(page.getByRole("list", { name: "Form list" }).getByRole("listitem")).toHaveCount(
    listBefore + 1,
  );
  await page.getByRole("link", { name: title }).click();
  await page.getByLabel("Form title").fill(renamed);
  await page.getByRole("button", { name: "Save Form" }).click();
  await expect(page.getByRole("heading", { name: renamed })).toBeVisible();
  await page.getByRole("link", { name: "Forms" }).click();
  await expect(page.getByRole("list", { name: "Form list" }).getByRole("listitem")).toHaveCount(
    listBefore + 1,
  );
  await expect(page.getByRole("link", { name: title })).toHaveCount(0);
  await page.getByRole("link", { name: renamed }).click();
  const reopened = page.getByRole("list", { name: "Questions" }).locator(":scope > li");
  for (const [index, prompt] of prompts.entries()) {
    await expect(reopened.nth(index).getByLabel(/Question prompt/)).toHaveValue(prompt);
  }

  // A blank title is refused on edit too, keeping the saved title.
  await page.getByLabel("Form title").fill("   ");
  await page.getByRole("button", { name: "Save Form" }).click();
  await expect(page.getByRole("alert")).toContainText("A Form needs a title.");
  await expect(page.getByLabel("Form title")).toHaveValue(renamed);
  await page.getByRole("button", { name: "Sign out" }).click();

  // The public link works now, with no Account, and no Thank-you page
  // means exactly the fixed sentence after submitting.
  await page.goto(publicHref ?? "/");
  await expect(page.getByRole("heading", { name: renamed })).toBeVisible();
  await expect(page.locator('input[name][type="text"]')).toHaveCount(1);
  await expect(page.locator("textarea")).toHaveCount(1);
  await expect(page.locator('input[type="email"]')).toHaveCount(1);
  await page.getByLabel(/Your nickname/).fill("Ada");
  await page.getByLabel(/Tell us more/).fill("Lovely weekend.");
  await page.getByLabel(/Your email address/).fill("ada@example.com");
  await page.getByRole("button", { name: "Send response" }).click();
  await expect(page.getByText("Thanks, your response has been sent.", { exact: true })).toBeVisible();
  await expect(page.getByLabel(/Your nickname/)).toHaveCount(0);

  // The Submission was saved on that same Form.
  await signIn(page);
  await page.getByRole("link", { name: renamed }).click();
  const submissions = page.getByRole("list", { name: "Submissions" }).locator(":scope > li");
  await expect(submissions).toHaveCount(1);
  await expect(submissions.first()).toContainText("Ada");
  await expect(submissions.first()).toContainText("Lovely weekend.");
  await expect(submissions.first()).toContainText("ada@example.com");
  await submissions.first().getByRole("button", { name: "Delete" }).click();
  await expect(submissions).toHaveCount(0);
});

test("a Form with no Questions shows its title at the public link and refuses a Submission", async ({
  page,
  request,
}) => {
  const title = `Empty feedback ${Date.now()}`;

  await signIn(page);
  await page.getByRole("link", { name: "Create a Form" }).click();
  await page.getByLabel("Form title").fill(title);
  await page.getByRole("button", { name: "Save Form" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  const publicHref = await page.locator("a.public-link").getAttribute("href");
  expect(publicHref).toMatch(/^\/f\/form-/);
  const submissions = page.getByRole("list", { name: "Submissions" }).locator(":scope > li");
  await expect(submissions).toHaveCount(0);
  await page.getByRole("button", { name: "Sign out" }).click();

  await page.goto(publicHref ?? "/");
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("This form has no questions, so it cannot be sent.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Send response" })).toHaveCount(0);
  await expect(page.getByRole("textbox")).toHaveCount(0);

  // Even a directly posted Submission is refused and nothing is saved.
  const refused = await request.post(`${publicHref}/submit`, {
    data: "anything=hello",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
  expect(refused.url()).toContain(publicHref ?? "");
  expect(await refused.text()).toContain("This form has no questions");

  await signIn(page);
  await page.getByRole("link", { name: title }).click();
  await expect(
    page.getByRole("list", { name: "Submissions" }).locator(":scope > li"),
  ).toHaveCount(0);
});

test("the Account adds a Single choice, adds and removes Options but never below two, with no other Option", async ({
  page,
}) => {
  const title = `Choice form ${Date.now()}`;

  await signIn(page);
  await page.getByRole("link", { name: "Create a Form" }).click();
  await page.getByLabel("Form title").fill(title);
  await page.getByRole("button", { name: "Save Form" }).click();
  const publicHref = await page.locator("a.public-link").getAttribute("href");

  await page.getByRole("button", { name: "Add Single choice question" }).click();
  const items = page.getByRole("list", { name: "Questions" }).locator(":scope > li");
  await expect(items).toHaveCount(1);
  await expect(items.first().getByText("Single choice", { exact: true })).toBeVisible();
  await expect(items.first().getByText(/other/i)).toHaveCount(0);

  // The prompt is editable, like every other Question.
  await items.first().getByLabel(/Question prompt/).fill("Pick a colour");
  await items.first().getByRole("button", { name: "Save prompt" }).click();
  await expect(items.first().getByLabel(/Question prompt/)).toHaveValue("Pick a colour");

  // A new Single choice starts usable with two Options.
  const options = items.first().getByRole("list", { name: "Options" }).getByRole("listitem");
  await expect(options).toHaveCount(2);

  // Add an Option, then rename each one I wrote.
  await items.first().getByRole("button", { name: "Add Option" }).click();
  await expect(options).toHaveCount(3);
  const labels = ["Red", "Blue", "Green"];
  for (const [index, label] of labels.entries()) {
    await options.nth(index).getByLabel(/Option label/).fill(label);
    await options.nth(index).getByRole("button", { name: "Save option" }).click();
    await expect(options.nth(index).getByLabel(/Option label/)).toHaveValue(label);
  }

  // An empty Option label is refused.
  await options.nth(0).getByLabel(/Option label/).fill("   ");
  await options.nth(0).getByRole("button", { name: "Save option" }).click();
  await expect(page.getByRole("alert")).toContainText("An Option needs a label.");
  await expect(options.nth(0).getByLabel(/Option label/)).toHaveValue("Red");

  // Remove one Option, then a further removal below two is refused.
  await options.nth(2).getByRole("button", { name: "Remove option" }).click();
  await expect(options).toHaveCount(2);
  await options.nth(1).getByRole("button", { name: "Remove option" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "A Single choice needs at least 2 Options.",
  );
  await expect(options).toHaveCount(2);
  await expect(options.nth(0).getByLabel(/Option label/)).toHaveValue("Red");
  await expect(options.nth(1).getByLabel(/Option label/)).toHaveValue("Blue");

  // The Respondent sees exactly those choice cards, no other, picks one.
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto(publicHref ?? "/");
  await expect(page.locator("form").getByText(/^other$/i)).toHaveCount(0);
  const card = page.locator("label.choice-card", { hasText: "Blue" });
  const cardBox = await card.boundingBox();
  expect(cardBox?.height).toBeGreaterThanOrEqual(56);
  expect(await background(card)).toBe("rgb(255, 255, 255)");
  await expect(page.locator("label.choice-card")).toHaveCount(2);
  await page.getByLabel("Blue").check();
  await expect(page.getByLabel("Blue")).toBeChecked();
  await page.getByLabel("Red").check();
  await expect(page.getByLabel("Red")).toBeChecked();
  await expect(page.getByLabel("Blue")).not.toBeChecked();
  await page.getByRole("button", { name: "Send response" }).click();
  await expect(page.getByText("Thanks, your response has been sent.", { exact: true })).toBeVisible();

  await signIn(page);
  await page.getByRole("link", { name: title }).click();
  const submissions = page.getByRole("list", { name: "Submissions" }).locator(":scope > li");
  await expect(submissions).toHaveCount(1);
  await expect(submissions.first()).toContainText("Pick a colour");
  await expect(submissions.first()).toContainText("Red");
  await submissions.first().getByRole("button", { name: "Delete" }).click();
});

test("the Account marks a Question required, moves Questions and removes one, and the Respondent sees that", async ({
  page,
}) => {
  const title = `Reorder form ${Date.now()}`;

  await signIn(page);
  await page.getByRole("link", { name: "Create a Form" }).click();
  await page.getByLabel("Form title").fill(title);
  await page.getByRole("button", { name: "Save Form" }).click();
  const publicHref = await page.locator("a.public-link").getAttribute("href");

  await page.getByRole("button", { name: "Add Short text question" }).click();
  await page.getByRole("button", { name: "Add Long text question" }).click();
  await page.getByRole("button", { name: "Add Single choice question" }).click();

  const items = page.getByRole("list", { name: "Questions" }).locator(":scope > li");
  await expect(items).toHaveCount(3);
  const prompts = ["First name", "A long message", "Favourite colour"];
  for (const [index, prompt] of prompts.entries()) {
    await items.nth(index).getByLabel(/Question prompt/).fill(prompt);
    await items.nth(index).getByRole("button", { name: "Save prompt" }).click();
    await expect(items.nth(index).getByLabel(/Question prompt/)).toHaveValue(prompt);
  }

  // Required is a flag on any Question: mark the Short text required,
  // then not required again.
  await items.nth(0).getByRole("button", { name: "Mark required" }).click();
  await expect(items.nth(0).getByText("Required", { exact: true })).toBeVisible();
  await items.nth(0).getByRole("button", { name: "Mark not required" }).click();
  await expect(items.nth(0).getByText("Not required", { exact: true })).toBeVisible();

  // Move the last Question earlier twice, to the top of the Form.
  await items.nth(2).getByRole("button", { name: "Move earlier" }).click();
  await expect(items.nth(1).getByLabel(/Question prompt/)).toHaveValue("Favourite colour");
  await items.nth(1).getByRole("button", { name: "Move earlier" }).click();
  await expect(items.nth(0).getByLabel(/Question prompt/)).toHaveValue("Favourite colour");
  await expect(items.nth(0).getByRole("button", { name: "Move earlier" })).toBeDisabled();
  await expect(items.nth(2).getByRole("button", { name: "Move later" })).toBeDisabled();

  // Move it later once: order is now name, colour, message.
  await items.nth(0).getByRole("button", { name: "Move later" }).click();
  await expect(items.nth(0).getByLabel(/Question prompt/)).toHaveValue("First name");
  await expect(items.nth(1).getByLabel(/Question prompt/)).toHaveValue("Favourite colour");
  await expect(items.nth(2).getByLabel(/Question prompt/)).toHaveValue("A long message");

  // Mark the Single choice required, however it is reached.
  await items.nth(1).getByRole("button", { name: "Mark required" }).click();
  await expect(items.nth(1).getByText("Required", { exact: true })).toBeVisible();
  await expect(items.nth(1).getByRole("button", { name: "Mark not required" })).toBeVisible();

  // Remove the Long text Question.
  await items.nth(2).getByRole("button", { name: "Remove question" }).click();
  await expect(items).toHaveCount(2);
  await expect(page.getByLabel(/Question prompt/)).toHaveCount(2);

  // The Respondent sees the new order, no removed Question, and is
  // refused while the now-required Single choice is empty.
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto(publicHref ?? "/");
  await expect(page.getByLabel(/A long message/)).toHaveCount(0);
  await expect(page.getByLabel(/First name/)).toBeVisible();
  await expect(page.getByLabel("Option 1")).toBeVisible();
  const nameBox = await page.getByLabel(/First name/).boundingBox();
  const colourBox = await page.getByLabel("Option 1").boundingBox();
  expect(nameBox && colourBox && nameBox.y).toBeLessThan(colourBox?.y ?? 0);

  await page.getByLabel(/First name/).fill("Ada");
  await page.getByRole("button", { name: "Send response" }).click();
  await expect(page.getByRole("alert")).toContainText("Your response wasn’t sent");
  await expect(page.getByText("This question needs an answer.")).toBeVisible();

  // Answering the Single choice lets the Submission through.
  await page.getByLabel("Option 2").check();
  await page.getByRole("button", { name: "Send response" }).click();
  await expect(page.getByText("Thanks, your response has been sent.", { exact: true })).toBeVisible();

  await signIn(page);
  await page.getByRole("link", { name: title }).click();
  const submissions = page.getByRole("list", { name: "Submissions" }).locator(":scope > li");
  await expect(submissions).toHaveCount(1);
  await expect(submissions.first()).toContainText("First name");
  await expect(submissions.first()).toContainText("Ada");
  await expect(submissions.first()).toContainText("Favourite colour");
  await expect(submissions.first()).toContainText("Option 2");
  await expect(submissions.first()).not.toContainText("A long message");

  // Removing a Question that already has an answer removes it from the
  // Form and from that Submission, and does not break the rest.
  const questionsNow = page.getByRole("list", { name: "Questions" }).locator(":scope > li");
  await expect(questionsNow.nth(0).getByLabel(/Question prompt/)).toHaveValue("First name");
  await questionsNow.nth(0).getByRole("button", { name: "Remove question" }).click();
  await expect(questionsNow).toHaveCount(1);
  await expect(questionsNow.nth(0).getByLabel(/Question prompt/)).toHaveValue("Favourite colour");
  await expect(submissions.first()).not.toContainText("Ada");
  await expect(submissions.first()).toContainText("Option 2");
  await submissions.first().getByRole("button", { name: "Delete" }).click();

  // Required can be turned off again.
  const reopened = page.getByRole("list", { name: "Questions" }).locator(":scope > li");
  await reopened.nth(0).getByRole("button", { name: "Mark not required" }).click();
  await expect(reopened.nth(0).getByText("Not required", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto(publicHref ?? "/");
  await expect(page.getByLabel(/First name/)).toHaveCount(0);
  await expect(page.getByLabel("Option 1")).toBeVisible();
});

test("a new Form has no Thank-you page until the Account writes one mentioning a Question, and blanks stay blank", async ({
  page,
}) => {
  const title = `Thanks form ${Date.now()}`;

  await signIn(page);
  await page.getByRole("link", { name: "Create a Form" }).click();
  await page.getByLabel("Form title").fill(title);
  await page.getByRole("button", { name: "Save Form" }).click();
  const publicHref = await page.locator("a.public-link").getAttribute("href");

  // No Thank-you page yet: the editor shows only the fixed sentence.
  const thanks = page.getByRole("region", { name: "Thank-you page" });
  await expect(thanks).toContainText("Thanks, your response has been sent.");
  await expect(thanks.getByRole("button", { name: "Remove Thank-you page" })).toHaveCount(0);

  await page.getByRole("button", { name: "Add Short text question" }).click();
  await page.getByRole("button", { name: "Add Short text question" }).click();
  const items = page.getByRole("list", { name: "Questions" }).locator(":scope > li");
  await expect(items).toHaveCount(2);
  await items.nth(0).getByLabel(/Question prompt/).fill("Nickname");
  await items.nth(0).getByRole("button", { name: "Save prompt" }).click();
  await items.nth(1).getByLabel(/Question prompt/).fill("Favourite colour");
  await items.nth(1).getByRole("button", { name: "Save prompt" }).click();

  // Blank Thank-you text is refused and adds nothing.
  await thanks.getByLabel("Thank-you page text").fill("   ");
  await thanks.getByRole("button", { name: "Add text to Thank-you page" }).click();
  await expect(page.getByRole("alert")).toContainText("A Thank-you page needs some text.");
  await expect(thanks).toContainText("Thanks, your response has been sent.");

  // Write the page in order: text, a mention, text, a line break, text, a mention.
  await thanks.getByLabel("Thank-you page text").fill("Hello ");
  await thanks.getByRole("button", { name: "Add text to Thank-you page" }).click();
  await expect(thanks.getByLabel("Thank-you text")).toHaveValue("Hello ");

  await thanks.getByRole("button", { name: "Mention Nickname" }).click();
  await thanks.getByLabel("Thank-you page text").fill(", thanks!");
  await thanks.getByRole("button", { name: "Add text to Thank-you page" }).click();
  await thanks.getByRole("button", { name: "Add line break to Thank-you page" }).click();
  await thanks.getByLabel("Thank-you page text").fill("Your colour was: ");
  await thanks.getByRole("button", { name: "Add text to Thank-you page" }).click();
  await thanks.getByRole("button", { name: "Mention Favourite colour" }).click();
  await thanks.getByLabel("Thank-you page text").fill(".");
  await thanks.getByRole("button", { name: "Add text to Thank-you page" }).click();

  await expect(thanks).toContainText("Hello Nickname, thanks!");
  await expect(thanks).toContainText("Your colour was: Favourite colour.");

  // A mention stores the Question, not its old words: renaming the
  // Question changes what the mention reads in the editor.
  await items.nth(0).getByLabel(/Question prompt/).fill("Your nickname");
  await items.nth(0).getByRole("button", { name: "Save prompt" }).click();
  await expect(thanks).toContainText("Hello Your nickname, thanks!");

  // The text can be edited in place.
  await thanks.getByLabel("Thank-you text").first().fill("Hi ");
  await thanks.getByRole("button", { name: "Save text" }).first().click();
  await expect(thanks).toContainText("Hi Your nickname, thanks!");

  // As a Respondent with answers: only the Thank-you page, on this
  // Service address, with the answers filled into the mentions.
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto(publicHref ?? "/");
  await page.getByLabel(/Your nickname/).fill("Ada");
  await page.getByLabel(/Favourite colour/).fill("Blue");
  await page.getByRole("button", { name: "Send response" }).click();
  await expect(page.getByText("Hi Ada, thanks!")).toBeVisible();
  await expect(page.getByText("Your colour was: Blue.")).toBeVisible();
  await expect(page.getByLabel(/Your nickname/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Send response" })).toHaveCount(0);
  expect(new URL(page.url()).pathname).toContain("/thanks/");
  expect(new URL(page.url()).origin).toBe("http://127.0.0.1:3000");

  // As a Respondent leaving both optional Questions blank: the mentions
  // stay blank rather than inventing text.
  await page.goto(publicHref ?? "/");
  await page.getByRole("button", { name: "Send response" }).click();
  await expect(page.getByText("Hi , thanks!")).toBeVisible();
  await expect(page.getByText("Your colour was: .")).toBeVisible();

  // Removing the Thank-you page returns the Form to the fixed sentence.
  await signIn(page);
  await page.getByRole("link", { name: title }).click();
  const thanksAgain = page.getByRole("region", { name: "Thank-you page" });
  await thanksAgain.getByRole("button", { name: "Remove Thank-you page" }).click();
  await expect(thanksAgain).toContainText("Thanks, your response has been sent.");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto(publicHref ?? "/");
  await page.getByLabel(/Your nickname/).fill("Ada");
  await page.getByRole("button", { name: "Send response" }).click();
  await expect(page.getByText("Thanks, your response has been sent.", { exact: true })).toBeVisible();
  await expect(page.getByText("Hi Ada, thanks!")).toHaveCount(0);
});

test("removing the last words of a Thank-you page brings back the fixed sentence, not blank lines", async ({
  page,
}) => {
  const title = `Break-only thanks ${Date.now()}`;

  await signIn(page);
  await page.getByRole("link", { name: "Create a Form" }).click();
  await page.getByLabel("Form title").fill(title);
  await page.getByRole("button", { name: "Save Form" }).click();
  const publicHref = await page.locator("a.public-link").getAttribute("href");
  await page.getByRole("button", { name: "Add Short text question" }).click();

  const thanks = page.getByRole("region", { name: "Thank-you page" });
  await thanks.getByLabel("Thank-you page text").fill("Only words");
  await thanks.getByRole("button", { name: "Add text to Thank-you page" }).click();
  await thanks.getByRole("button", { name: "Add line break to Thank-you page" }).click();
  await thanks.getByLabel("Thank-you page text").fill("Second line");
  await thanks.getByRole("button", { name: "Add text to Thank-you page" }).click();
  await expect(thanks).toContainText("Only words");
  await expect(thanks).toContainText("Second line");

  // Remove both text blocks, leaving only the line break behind.
  const blocks = thanks.getByRole("list", { name: "Thank-you page blocks" }).locator(":scope > li");
  await expect(blocks).toHaveCount(3);
  await blocks.nth(2).getByRole("button", { name: "Remove block" }).click();
  await blocks.nth(0).getByRole("button", { name: "Remove block" }).click();

  // No words left means no Thank-you page: the fixed sentence again.
  await expect(thanks).toContainText("Thanks, your response has been sent.");
  await expect(blocks).toHaveCount(0);
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto(publicHref ?? "/");
  await page.getByLabel(/Short text question/).fill("Ada");
  await page.getByRole("button", { name: "Send response" }).click();
  await expect(page.getByText("Thanks, your response has been sent.", { exact: true })).toBeVisible();
});

test("the Account confirms in the Form list and deletes a Form with its Questions, Submissions and public link", async ({
  page,
}) => {
  const title = `Delete me ${Date.now()}`;

  await signIn(page);
  await page.getByRole("link", { name: "Create a Form" }).click();
  await page.getByLabel("Form title").fill(title);
  await page.getByRole("button", { name: "Save Form" }).click();
  await page.getByRole("button", { name: "Add Short text question" }).click();
  const items = page.getByRole("list", { name: "Questions" }).locator(":scope > li");
  await items.first().getByLabel(/Question prompt/).fill("Your nickname");
  await items.first().getByRole("button", { name: "Save prompt" }).click();
  const publicHref = await page.locator("a.public-link").getAttribute("href");
  expect(publicHref).toMatch(/^\/f\/form-/);
  const formId = publicHref?.split("/").pop();

  // A Respondent Submission exists on it, so deletion must remove that too.
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto(publicHref ?? "/");
  await page.getByLabel(/Your nickname/).fill("Ada");
  await page.getByRole("button", { name: "Send response" }).click();
  await expect(page.getByText("Thanks, your response has been sent.", { exact: true })).toBeVisible();

  await signIn(page);
  await expect(page.getByRole("link", { name: title })).toBeVisible();
  const listBefore = await page
    .getByRole("list", { name: "Form list" })
    .getByRole("listitem")
    .count();

  // A signed-out direct confirm deletes nothing.
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.request.post(`/forms/${formId}/delete/confirm`, {
    data: "",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
  await signIn(page);
  await expect(page.getByRole("link", { name: title })).toBeVisible();

  // Delete from the Form list asks to confirm, in the editorial look.
  await page
    .getByRole("listitem")
    .filter({ hasText: title })
    .getByRole("link", { name: "Delete", exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp(`/forms/${formId}/delete$`));
  await expect(page.getByRole("heading", { name: "Delete this Form?" })).toBeVisible();
  await expect(page.getByText(new RegExp(`Delete “${title}”`))).toBeVisible();
  await expect(page.getByText(/Questions, Submissions and its public link will be gone/)).toBeVisible();
  await expectPearl(page);
  await expectGeist(page);
  expect(await background(page.locator(".confirm-surface"))).toBe("rgb(255, 255, 255)");
  const confirm = page.getByRole("button", { name: "Delete Form" });
  const confirmBox = await confirm.boundingBox();
  expect(confirmBox?.height).toBeGreaterThanOrEqual(44);
  expect(await background(confirm)).toBe("rgb(159, 18, 57)");

  // Cancelling keeps the Form, its Questions and its public link.
  await page.getByRole("link", { name: "Cancel" }).click();
  await expect(page.getByRole("link", { name: title })).toBeVisible();
  await page.goto(publicHref ?? "/");
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await page.goto("/forms");

  // Confirming removes the Form from the list.
  await page
    .getByRole("listitem")
    .filter({ hasText: title })
    .getByRole("link", { name: "Delete", exact: true })
    .click();
  await page.getByRole("button", { name: "Delete Form" }).click();
  await expect(page.getByRole("heading", { name: "Forms" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Form list" }).getByRole("listitem")).toHaveCount(
    listBefore - 1,
  );
  await expect(page.getByRole("link", { name: title })).toHaveCount(0);

  // Its Questions and Submissions are gone with it: neither the editor
  // nor the public link opens the Form any more.
  const editor = await page.goto(`/forms/${formId}`);
  expect(editor?.status()).toBe(404);
  await expect(page.getByText("This page is not here.")).toBeVisible();
  await expect(page.getByLabel(/Your nickname/)).toHaveCount(0);

  const publicPage = await page.goto(publicHref ?? "/");
  expect(publicPage?.status()).toBe(404);
  await expect(page.getByText("This page is not here.")).toBeVisible();
  await expect(page.getByRole("heading", { name: title })).toHaveCount(0);
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Send response" })).toHaveCount(0);
});

test("adding a Question kind this ticket does not offer is refused, not silently dropped", async ({
  page,
}) => {
  await signIn(page);

  const response = await page.request.post("/forms/contact-us/questions", {
    data: "kind=not_a_question_kind",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
  expect(response.url()).toContain("/forms/contact-us?refused=question");

  await page.goto(response.url());
  await expect(page.getByText("That Question was not added.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Questions" }).locator(":scope > li")).toHaveCount(
    4,
  );
});

test("a refused response keeps answers out of the URL and links each error to its field", async ({
  page,
}) => {
  await page.goto("/f/contact-us");
  await page.getByRole("button", { name: "Send response" }).click();

  await expect(page.getByRole("alert")).toContainText("Your response wasn’t sent");
  expect(page.url()).not.toContain("q-name");
  expect(page.url()).not.toContain("q-email");

  const name = page.getByLabel("Your name");
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  const nameErrorId = await name.getAttribute("aria-describedby");
  expect(nameErrorId).toBeTruthy();
  await expect(page.locator(`#${nameErrorId}`)).toContainText("This question needs an answer.");

  // A second refusal keeps the typed answers (in the store, not the URL),
  // and marks only the field that is actually wrong.
  await name.fill("Ada Lovelace");
  await page.getByLabel("Your message").fill("Please send the spring catalog.");
  await page.getByLabel("Your email").fill("not-an-email");
  await page.getByRole("button", { name: "Send response" }).click();

  await expect(page.getByRole("alert")).toContainText("Your response wasn’t sent");
  expect(page.url()).not.toContain("Ada");
  expect(page.url()).not.toContain("not-an-email");
  await expect(page.getByLabel("Your name")).toHaveValue("Ada Lovelace");
  await expect(page.getByLabel("Your message")).toHaveValue("Please send the spring catalog.");
  await expect(page.getByLabel("Your email")).toHaveValue("not-an-email");
  await expect(page.getByLabel("Your name")).not.toHaveAttribute("aria-invalid", "true");

  const email = page.getByLabel("Your email");
  await expect(email).toBeFocused();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  const emailErrorId = await email.getAttribute("aria-describedby");
  expect(emailErrorId).toBeTruthy();
  await expect(page.locator(`#${emailErrorId}`)).toContainText(
    "This answer is not an email address.",
  );
});

test("a malformed refusal token is harmless, and responses carry security headers", async ({
  request,
}) => {
  const malformed = await request.get("/f/contact-us?refused=q-name.toString");
  expect(malformed.status()).toBe(200);
  expect(await malformed.text()).not.toContain("This Submission was not sent");

  const root = await request.get("/");
  expect(root.headers()["x-content-type-options"]).toBe("nosniff");
  expect(root.headers()["x-frame-options"]).toBe("DENY");
  expect(root.headers()["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(root.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(root.headers()["x-powered-by"]).toBeUndefined();
});

test("the phone layout has no horizontal overflow and puts adding before editing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await expect(page.getByRole("heading", { name: "Forms" })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBe(true);

  await page.getByRole("link", { name: "Contact us" }).click();
  await expect(page.getByRole("heading", { name: "Contact us" })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBe(true);

  const add = await page.getByRole("button", { name: "Add Short text question" }).boundingBox();
  const firstQuestion = await page
    .getByRole("list", { name: "Questions" })
    .locator(":scope > li")
    .first()
    .boundingBox();
  expect(add?.y ?? Infinity).toBeLessThan(firstQuestion?.y ?? 0);

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto("/f/contact-us");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBe(true);
  await page.getByRole("button", { name: "Send response" }).click();
  await expect(page.getByRole("alert")).toContainText("Your response wasn’t sent");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBe(true);
});
