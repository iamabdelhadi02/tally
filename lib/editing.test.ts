import assert from "node:assert/strict";
import { test } from "node:test";
import { createInMemoryStore } from "./db.ts";
import {
  applyEdit,
  editRefusals,
  handleEdit,
  isEditRefusal,
  parseEdit,
  type EditCommand,
} from "./editing.ts";
import { createSession } from "./session.ts";
import { readThankYouBlocks } from "./thank-you.ts";

// Fast in-process tests through the deepened editing interface
// (guard -> parse -> apply -> outcome), using the internal in-memory
// store adapter. Each test gets a fresh seeded store ("Contact us":
// q-name required short text, q-message required long text, q-heard
// single choice with o-friend/o-web/o-social, q-email required; a
// seeded Thank-you page ty-1..ty-5; three seeded Submissions).
//
// Several tests pin PRESERVED behavior deliberately: move, required,
// question-remove, submission-delete, and form delete-confirm always
// reported saved even when nothing was applied. applyEdit keeps that
// mapping; these tests make the preservation explicit.

const ACCOUNT = "account-reviewer";
const FORM = "contact-us";

function setup() {
  const db = createInMemoryStore();
  const apply = (command: EditCommand, accountId: string | null = ACCOUNT) =>
    applyEdit(db, accountId, command);
  return { db, apply };
}

const titleOf = (db: ReturnType<typeof createInMemoryStore>, formId: string) =>
  (db.prepare("SELECT title FROM form WHERE id = ?").get(formId) as { title: string } | undefined)
    ?.title;
const promptOf = (db: ReturnType<typeof createInMemoryStore>, questionId: string) =>
  (
    db.prepare("SELECT prompt FROM question WHERE id = ?").get(questionId) as
      | { prompt: string }
      | undefined
  )?.prompt;
const questionRow = (db: ReturnType<typeof createInMemoryStore>, questionId: string) =>
  db.prepare("SELECT * FROM question WHERE id = ?").get(questionId) as
    | { id: string; required: number; position: number }
    | undefined;
const questionOrder = (db: ReturnType<typeof createInMemoryStore>, formId: string) =>
  (
    db
      .prepare("SELECT id FROM question WHERE form_id = ? ORDER BY position")
      .all(formId) as { id: string }[]
  ).map((row) => row.id);
const optionLabels = (db: ReturnType<typeof createInMemoryStore>, questionId: string) =>
  (
    db
      .prepare("SELECT label FROM option WHERE question_id = ? ORDER BY position")
      .all(questionId) as { label: string }[]
  ).map((row) => row.label);

// ---------------------------------------------------------------------
// Vocabulary

test("the refusal vocabulary is pinned: one home, exact wire values", () => {
  assert.deepEqual(editRefusals, {
    title: "title",
    prompt: "prompt",
    question: "question",
    minOptions: "min-options",
    optionLabel: "option-label",
    thankYouText: "thank-you-text",
    thankYou: "thank-you",
  });
  for (const value of Object.values(editRefusals)) assert.equal(isEditRefusal(value), true);
  assert.equal(isEditRefusal("password"), false);
  assert.equal(isEditRefusal("options"), false);
  assert.equal(isEditRefusal(""), false);
  assert.equal(isEditRefusal(undefined), false);
});

// ---------------------------------------------------------------------
// Guard

test("no Account, no edit: unauthenticated and nothing is applied", () => {
  const { db, apply } = setup();
  const command: EditCommand = {
    kind: "updateQuestionPrompt",
    formId: FORM,
    questionId: "q-name",
    prompt: "Hacked",
  };
  assert.deepEqual(apply(command, null), { kind: "unauthenticated", pathname: "/", search: "" });
  assert.deepEqual(apply(command, "no-such-account"), {
    kind: "unauthenticated",
    pathname: "/",
    search: "",
  });
  assert.equal(promptOf(db, "q-name"), "Your name");

  const before = (db.prepare("SELECT COUNT(*) AS n FROM form").get() as { n: number }).n;
  assert.equal(apply({ kind: "createForm", title: "Nope" }, null).kind, "unauthenticated");
  assert.equal((db.prepare("SELECT COUNT(*) AS n FROM form").get() as { n: number }).n, before);
});

// ---------------------------------------------------------------------
// Parsing

test("parseEdit mirrors the old routes: first value wins, missing reads '', required is exactly 'true'", () => {
  assert.deepEqual(
    parseEdit({ kind: "updateQuestionPrompt", formId: FORM, questionId: "q-name" }, [
      ["prompt", "First"],
      ["prompt", "Second"],
    ]),
    { kind: "updateQuestionPrompt", formId: FORM, questionId: "q-name", prompt: "First" },
  );
  assert.deepEqual(
    parseEdit({ kind: "updateQuestionPrompt", formId: FORM, questionId: "q-name" }, []),
    { kind: "updateQuestionPrompt", formId: FORM, questionId: "q-name", prompt: "" },
  );
  assert.deepEqual(
    parseEdit({ kind: "setQuestionRequired", formId: FORM, questionId: "q-name" }, [
      ["required", "true"],
    ]),
    { kind: "setQuestionRequired", formId: FORM, questionId: "q-name", required: true },
  );
  assert.deepEqual(
    parseEdit({ kind: "setQuestionRequired", formId: FORM, questionId: "q-name" }, [
      ["required", "false"],
    ]),
    { kind: "setQuestionRequired", formId: FORM, questionId: "q-name", required: false },
  );
  // The mention's posted field is questionId; the command names it plainly.
  assert.deepEqual(
    parseEdit({ kind: "addThankYouMention", formId: FORM }, [["questionId", "q-name"]]),
    { kind: "addThankYouMention", formId: FORM, mentionQuestionId: "q-name" },
  );
  // Direction stays raw at parse time; validation is apply's business.
  assert.deepEqual(
    parseEdit({ kind: "moveQuestion", formId: FORM, questionId: "q-name" }, [
      ["direction", "sideways"],
    ]),
    { kind: "moveQuestion", formId: FORM, questionId: "q-name", direction: "sideways" },
  );
  assert.deepEqual(
    parseEdit({ kind: "addQuestion", formId: FORM }, [["kind", "email"]]),
    { kind: "addQuestion", formId: FORM, questionKind: "email" },
  );
});

// ---------------------------------------------------------------------
// Form title: create, update, delete

test("createForm: blank title is refused to /forms/new; a name saves as ?saved=created and stores trimmed", () => {
  const { db, apply } = setup();
  assert.deepEqual(apply({ kind: "createForm", title: "  " }), {
    kind: "refused",
    reason: "title",
    pathname: "/forms/new",
  });
  const saved = apply({ kind: "createForm", title: "  Survey  " });
  assert.equal(saved.kind, "saved");
  if (saved.kind !== "saved") return;
  assert.equal(saved.search, "?saved=created");
  assert.match(saved.pathname, /^\/forms\/form-/);
  assert.equal(titleOf(db, saved.pathname.slice("/forms/".length)), "Survey");
});

test("updateFormTitle: blank refused (title, no anchor), saved otherwise", () => {
  const { db, apply } = setup();
  assert.deepEqual(apply({ kind: "updateFormTitle", formId: FORM, title: "" }), {
    kind: "refused",
    reason: "title",
    pathname: `/forms/${FORM}`,
  });
  assert.equal(titleOf(db, FORM), "Contact us");
  assert.deepEqual(apply({ kind: "updateFormTitle", formId: FORM, title: " Reach us " }), {
    kind: "saved",
    pathname: `/forms/${FORM}`,
    search: "?saved=1",
  });
  assert.equal(titleOf(db, FORM), "Reach us");
});

test("deleteForm: always the list with no ?saved=, whether or not the Form existed (preserved)", () => {
  const { db, apply } = setup();
  assert.deepEqual(apply({ kind: "deleteForm", formId: FORM }), {
    kind: "saved",
    pathname: "/forms",
    search: "",
  });
  assert.equal(titleOf(db, FORM), undefined);
  assert.deepEqual(apply({ kind: "deleteForm", formId: "missing" }), {
    kind: "saved",
    pathname: "/forms",
    search: "",
  });
});

// ---------------------------------------------------------------------
// Questions

test("addQuestion: unknown kind or missing Form refused (question, #questions); a kind lands anchored as the new Question", () => {
  const { db, apply } = setup();
  assert.deepEqual(apply({ kind: "addQuestion", formId: FORM, questionKind: "file_upload" }), {
    kind: "refused",
    reason: "question",
    pathname: `/forms/${FORM}`,
    anchor: "questions",
  });
  assert.deepEqual(apply({ kind: "addQuestion", formId: "missing", questionKind: "email" }), {
    kind: "refused",
    reason: "question",
    pathname: "/forms/missing",
    anchor: "questions",
  });
  const saved = apply({ kind: "addQuestion", formId: FORM, questionKind: "single_choice" });
  assert.equal(saved.kind, "saved");
  if (saved.kind !== "saved" || !saved.anchor) return;
  const newId = saved.anchor.slice("question-".length);
  assert.equal(promptOf(db, newId), "Single choice question");
  assert.deepEqual(optionLabels(db, newId), ["Option 1", "Option 2"]);
  assert.equal(questionOrder(db, FORM).at(-1), newId);
});

test("updateQuestionPrompt: blank refused (prompt, question anchor); saved stores trimmed", () => {
  const { db, apply } = setup();
  assert.deepEqual(
    apply({ kind: "updateQuestionPrompt", formId: FORM, questionId: "q-name", prompt: " " }),
    {
      kind: "refused",
      reason: "prompt",
      pathname: `/forms/${FORM}`,
      anchor: "question-q-name",
    },
  );
  assert.equal(promptOf(db, "q-name"), "Your name");
  assert.deepEqual(
    apply({ kind: "updateQuestionPrompt", formId: FORM, questionId: "q-name", prompt: "Full name" }),
    { kind: "saved", pathname: `/forms/${FORM}`, search: "?saved=1", anchor: "question-q-name" },
  );
  assert.equal(promptOf(db, "q-name"), "Full name");
});

test("setQuestionRequired: toggles, and a missing Question still reports saved (preserved)", () => {
  const { db, apply } = setup();
  assert.deepEqual(
    apply({ kind: "setQuestionRequired", formId: FORM, questionId: "q-heard", required: true }),
    { kind: "saved", pathname: `/forms/${FORM}`, search: "?saved=1", anchor: "question-q-heard" },
  );
  assert.equal(questionRow(db, "q-heard")?.required, 1);
  assert.deepEqual(
    apply({ kind: "setQuestionRequired", formId: FORM, questionId: "missing", required: true }),
    { kind: "saved", pathname: `/forms/${FORM}`, search: "?saved=1", anchor: "question-missing" },
  );
});

test("moveQuestion: swaps neighbours; at the edge, missing, or a bogus direction still reports saved (preserved)", () => {
  const { db, apply } = setup();
  assert.deepEqual(
    apply({ kind: "moveQuestion", formId: FORM, questionId: "q-message", direction: "earlier" }),
    { kind: "saved", pathname: `/forms/${FORM}`, search: "?saved=1", anchor: "question-q-message" },
  );
  assert.deepEqual(questionOrder(db, FORM).slice(0, 2), ["q-message", "q-name"]);

  const before = questionOrder(db, FORM);
  for (const command of [
    { kind: "moveQuestion", formId: FORM, questionId: "q-message", direction: "earlier" },
    { kind: "moveQuestion", formId: FORM, questionId: "q-name", direction: "sideways" },
    { kind: "moveQuestion", formId: FORM, questionId: "missing", direction: "later" },
  ] as EditCommand[]) {
    assert.equal(apply(command).kind, "saved");
    assert.deepEqual(questionOrder(db, FORM), before);
  }
});

test("removeQuestion: removes (with cascade) and a missing Question still reports saved to #questions (preserved)", () => {
  const { db, apply } = setup();
  assert.deepEqual(apply({ kind: "removeQuestion", formId: FORM, questionId: "q-name" }), {
    kind: "saved",
    pathname: `/forms/${FORM}`,
    search: "?saved=1",
    anchor: "questions",
  });
  assert.equal(questionRow(db, "q-name"), undefined);
  assert.deepEqual(apply({ kind: "removeQuestion", formId: FORM, questionId: "missing" }), {
    kind: "saved",
    pathname: `/forms/${FORM}`,
    search: "?saved=1",
    anchor: "questions",
  });
});

// ---------------------------------------------------------------------
// Options

test("addOption: saved on a Single choice; refused (question) elsewhere or missing", () => {
  const { db, apply } = setup();
  assert.deepEqual(apply({ kind: "addOption", formId: FORM, questionId: "q-heard" }), {
    kind: "saved",
    pathname: `/forms/${FORM}`,
    search: "?saved=1",
    anchor: "question-q-heard",
  });
  assert.deepEqual(optionLabels(db, "q-heard"), ["A friend", "Web search", "Social media", "Option 4"]);
  assert.deepEqual(apply({ kind: "addOption", formId: FORM, questionId: "q-name" }), {
    kind: "refused",
    reason: "question",
    pathname: `/forms/${FORM}`,
    anchor: "question-q-name",
  });
});

test("updateOptionLabel: blank refused (option-label); saved stores trimmed", () => {
  const { db, apply } = setup();
  assert.deepEqual(
    apply({ kind: "updateOptionLabel", formId: FORM, questionId: "q-heard", optionId: "o-web", label: "" }),
    {
      kind: "refused",
      reason: "option-label",
      pathname: `/forms/${FORM}`,
      anchor: "question-q-heard",
    },
  );
  assert.deepEqual(
    apply({
      kind: "updateOptionLabel",
      formId: FORM,
      questionId: "q-heard",
      optionId: "o-web",
      label: " Search engine ",
    }),
    { kind: "saved", pathname: `/forms/${FORM}`, search: "?saved=1", anchor: "question-q-heard" },
  );
  assert.deepEqual(optionLabels(db, "q-heard"), ["A friend", "Search engine", "Social media"]);
});

test("removeOption: saved above the minimum; refused (min-options) at two", () => {
  const { db, apply } = setup();
  assert.deepEqual(
    apply({ kind: "removeOption", formId: FORM, questionId: "q-heard", optionId: "o-social" }),
    { kind: "saved", pathname: `/forms/${FORM}`, search: "?saved=1", anchor: "question-q-heard" },
  );
  assert.deepEqual(
    apply({ kind: "removeOption", formId: FORM, questionId: "q-heard", optionId: "o-web" }),
    {
      kind: "refused",
      reason: "min-options",
      pathname: `/forms/${FORM}`,
      anchor: "question-q-heard",
    },
  );
  assert.deepEqual(optionLabels(db, "q-heard"), ["A friend", "Web search"]);
});

// ---------------------------------------------------------------------
// Submissions

test("deleteSubmission: deletes and reports saved to #submissions; a missing one still reports saved (preserved)", () => {
  const { db, apply } = setup();
  const seeded = (
    db.prepare("SELECT id FROM submission ORDER BY created_at LIMIT 1").get() as { id: string }
  ).id;
  assert.deepEqual(apply({ kind: "deleteSubmission", formId: FORM, submissionId: seeded }), {
    kind: "saved",
    pathname: `/forms/${FORM}`,
    search: "?saved=1",
    anchor: "submissions",
  });
  assert.equal(
    db.prepare("SELECT id FROM submission WHERE id = ?").get(seeded),
    undefined,
  );
  assert.deepEqual(apply({ kind: "deleteSubmission", formId: FORM, submissionId: "missing" }), {
    kind: "saved",
    pathname: `/forms/${FORM}`,
    search: "?saved=1",
    anchor: "submissions",
  });
});

// ---------------------------------------------------------------------
// Thank-you page edits (transitions themselves live in lib/thank-you.ts)

test("addThankYouText: blank refused (thank-you-text, #thank-you); saved text stored untrimmed", () => {
  const { db, apply } = setup();
  assert.deepEqual(apply({ kind: "addThankYouText", formId: FORM, text: " " }), {
    kind: "refused",
    reason: "thank-you-text",
    pathname: `/forms/${FORM}`,
    anchor: "thank-you",
  });
  assert.deepEqual(apply({ kind: "addThankYouText", formId: FORM, text: "Hello " }), {
    kind: "saved",
    pathname: `/forms/${FORM}`,
    search: "?saved=1",
    anchor: "thank-you",
  });
  const blocks = readThankYouBlocks(db, FORM);
  assert.deepEqual(blocks.at(-1), { id: blocks.at(-1)?.id ?? "", kind: "text", text: "Hello " });
});

test("updateThankYouText: blank or missing block refused (thank-you-text); saved otherwise", () => {
  const { db, apply } = setup();
  assert.deepEqual(
    apply({ kind: "updateThankYouText", formId: FORM, blockId: "ty-1", text: "" }),
    {
      kind: "refused",
      reason: "thank-you-text",
      pathname: `/forms/${FORM}`,
      anchor: "thank-you",
    },
  );
  assert.deepEqual(
    apply({ kind: "updateThankYouText", formId: FORM, blockId: "missing", text: "Hi" }),
    {
      kind: "refused",
      reason: "thank-you-text",
      pathname: `/forms/${FORM}`,
      anchor: "thank-you",
    },
  );
  assert.deepEqual(
    apply({ kind: "updateThankYouText", formId: FORM, blockId: "ty-1", text: "Thanks! " }),
    { kind: "saved", pathname: `/forms/${FORM}`, search: "?saved=1", anchor: "thank-you" },
  );
  const firstBlock = readThankYouBlocks(db, FORM)[0];
  if (!firstBlock || firstBlock.kind !== "text") assert.fail("first block should be text");
  assert.equal(firstBlock.text, "Thanks! ");
});

test("addThankYouMention: saved for this Form's Question; refused (thank-you) for missing or foreign Questions", () => {
  const { db, apply } = setup();
  assert.deepEqual(apply({ kind: "addThankYouMention", formId: FORM, mentionQuestionId: "missing" }), {
    kind: "refused",
    reason: "thank-you",
    pathname: `/forms/${FORM}`,
    anchor: "thank-you",
  });
  db.prepare("INSERT INTO form (id, title) VALUES ('other', 'Other')").run();
  db.prepare(
    "INSERT INTO question (id, form_id, position, prompt, kind, required) VALUES ('q-other', 'other', 1, 'Other q', 'short_text', 0)",
  ).run();
  assert.deepEqual(apply({ kind: "addThankYouMention", formId: FORM, mentionQuestionId: "q-other" }), {
    kind: "refused",
    reason: "thank-you",
    pathname: `/forms/${FORM}`,
    anchor: "thank-you",
  });
  assert.deepEqual(apply({ kind: "addThankYouMention", formId: FORM, mentionQuestionId: "q-email" }), {
    kind: "saved",
    pathname: `/forms/${FORM}`,
    search: "?saved=1",
    anchor: "thank-you",
  });
});

test("addThankYouBreak: saved on a page with blocks; refused (thank-you) with none", () => {
  const { db, apply } = setup();
  assert.deepEqual(apply({ kind: "addThankYouBreak", formId: FORM }), {
    kind: "saved",
    pathname: `/forms/${FORM}`,
    search: "?saved=1",
    anchor: "thank-you",
  });
  db.prepare("INSERT INTO form (id, title) VALUES ('blank', 'Blank')").run();
  assert.deepEqual(apply({ kind: "addThankYouBreak", formId: "blank" }), {
    kind: "refused",
    reason: "thank-you",
    pathname: "/forms/blank",
    anchor: "thank-you",
  });
});

test("removeThankYouBlock: saved when removed; refused (thank-you) when missing", () => {
  const { db, apply } = setup();
  assert.deepEqual(apply({ kind: "removeThankYouBlock", formId: FORM, blockId: "missing" }), {
    kind: "refused",
    reason: "thank-you",
    pathname: `/forms/${FORM}`,
    anchor: "thank-you",
  });
  assert.deepEqual(apply({ kind: "removeThankYouBlock", formId: FORM, blockId: "ty-4" }), {
    kind: "saved",
    pathname: `/forms/${FORM}`,
    search: "?saved=1",
    anchor: "thank-you",
  });
  assert.equal(readThankYouBlocks(db, FORM).some((b) => b.id === "ty-4"), false);
});

test("removeThankYouPage: saved once, then refused (thank-you) with no page left", () => {
  const { db, apply } = setup();
  assert.deepEqual(apply({ kind: "removeThankYouPage", formId: FORM }), {
    kind: "saved",
    pathname: `/forms/${FORM}`,
    search: "?saved=1",
    anchor: "thank-you",
  });
  assert.deepEqual(readThankYouBlocks(db, FORM), []);
  assert.deepEqual(apply({ kind: "removeThankYouPage", formId: FORM }), {
    kind: "refused",
    reason: "thank-you",
    pathname: `/forms/${FORM}`,
    anchor: "thank-you",
  });
});

// ---------------------------------------------------------------------
// HTTP adapter (handleEdit): cookie guard before body, 303 outcomes

function post(fields: Record<string, string>, cookie?: string) {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.set(name, value);
  return new Request("http://tally.test/forms/contact-us/questions/q-name/prompt", {
    method: "POST",
    headers: cookie ? { cookie } : {},
    body,
  });
}

test("handleEdit: no session cookie redirects to / and applies nothing", async () => {
  const db = createInMemoryStore();
  const response = await handleEdit(
    post({ prompt: "Hacked" }),
    { kind: "updateQuestionPrompt", formId: FORM, questionId: "q-name" },
    db,
  );
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), "http://tally.test/");
  assert.equal(promptOf(db, "q-name"), "Your name");
});

test("handleEdit: a signed session for an unknown Account applies nothing", async () => {
  const db = createInMemoryStore();
  const response = await handleEdit(
    post({ prompt: "Hacked" }, `session=${createSession("ghost-account")}`),
    { kind: "updateQuestionPrompt", formId: FORM, questionId: "q-name" },
    db,
  );
  assert.equal(response.headers.get("location"), "http://tally.test/");
  assert.equal(promptOf(db, "q-name"), "Your name");
});

test("handleEdit: signed-in saves and refusals land on the exact legacy addresses", async () => {
  const db = createInMemoryStore();
  const cookie = `other=1; session=${createSession(ACCOUNT)}`;
  const target = { kind: "updateQuestionPrompt", formId: FORM, questionId: "q-name" } as const;

  const saved = await handleEdit(post({ prompt: "Full name" }, cookie), target, db);
  assert.equal(saved.status, 303);
  assert.equal(
    saved.headers.get("location"),
    "http://tally.test/forms/contact-us?saved=1#question-q-name",
  );
  assert.equal(promptOf(db, "q-name"), "Full name");

  const refusedResponse = await handleEdit(post({ prompt: " " }, cookie), target, db);
  assert.equal(
    refusedResponse.headers.get("location"),
    "http://tally.test/forms/contact-us?refused=prompt#question-q-name",
  );
  assert.equal(promptOf(db, "q-name"), "Full name");
});

test("handleEdit: a refused create lands on /forms/new?refused=title", async () => {
  const db = createInMemoryStore();
  const body = new FormData();
  body.set("title", "");
  const response = await handleEdit(
    new Request("http://tally.test/forms/create", {
      method: "POST",
      headers: { cookie: `session=${createSession(ACCOUNT)}` },
      body,
    }),
    { kind: "createForm" },
    db,
  );
  assert.equal(response.headers.get("location"), "http://tally.test/forms/new?refused=title");
});
