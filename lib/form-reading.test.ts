import assert from "node:assert/strict";
import { test } from "node:test";
import { createInMemoryStore } from "./db.ts";
import {
  readFormHeader,
  readFormQuestions,
  readFormSubmission,
  readFormSubmissions,
  readFormThankYou,
  readFullForm,
  readPublicForm,
  readThankYouSubmission,
} from "./form-reading.ts";

// Fast in-process tests through the form-reading slices, using the
// internal in-memory store adapter. Each test gets a fresh seeded store
// ("Contact us": q-name, q-message, q-heard with o-friend/o-web/o-social,
// q-email; a Thank-you page mentioning q-name; three Submissions dated
// 2026-11-02, 2026-11-20 and 2026-12-01).

const NEWEST_SEEDED = "sub-b7e3c5a1-6d24-4f8e-a39c-1e7042b8d6c5";
const MIDDLE_SEEDED = "sub-91a6f2d4-7c3b-4a95-8e06-5d2b1f4c8a73";
const OLDEST_SEEDED = "sub-4c9d7a0e-2f13-4e8a-9b61-0c7d5e33a1f2";

test("header slice returns id and title, or null for a missing Form", () => {
  const db = createInMemoryStore();
  assert.deepEqual(readFormHeader(db, "contact-us"), { id: "contact-us", title: "Contact us" });
  assert.equal(readFormHeader(db, "no-such-form"), null);
});

test("questions come back in position order, options in position order", () => {
  const db = createInMemoryStore();
  const questions = readFormQuestions(db, "contact-us");
  assert.deepEqual(
    questions.map((q) => q.id),
    ["q-name", "q-message", "q-heard", "q-email"],
  );
  assert.deepEqual(questions[2], {
    id: "q-heard",
    prompt: "How you heard about us",
    kind: "single_choice",
    required: false,
    options: [
      { id: "o-friend", label: "A friend" },
      { id: "o-web", label: "Web search" },
      { id: "o-social", label: "Social media" },
    ],
  });
  assert.equal(questions[0]?.required, true);

  // Position, not insertion order, decides: insert a Question at
  // position 0 and Options in reverse label order.
  db.prepare(
    "INSERT INTO question (id, form_id, position, prompt, kind, required) VALUES ('q-first', 'contact-us', 0, 'First?', 'short_text', 0)",
  ).run();
  db.prepare(
    "INSERT INTO option (id, question_id, position, label) VALUES ('o-z-last', 'q-heard', 9, 'Zebra'), ('o-a-earlier', 'q-heard', 0, 'Aardvark')",
  ).run();
  const reordered = readFormQuestions(db, "contact-us");
  assert.equal(reordered[0]?.id, "q-first");
  assert.deepEqual(
    reordered.find((q) => q.id === "q-heard")?.options.map((o) => o.id),
    ["o-a-earlier", "o-friend", "o-web", "o-social", "o-z-last"],
  );
});

test("thank-you slice keeps block order and mention identity", () => {
  const db = createInMemoryStore();
  assert.deepEqual(readFormThankYou(db, "contact-us"), [
    { id: "ty-1", kind: "text", text: "Thanks for contacting us, " },
    { id: "ty-2", kind: "mention", prompt: "Your name", questionId: "q-name" },
    { id: "ty-3", kind: "text", text: "!" },
    { id: "ty-4", kind: "break" },
    { id: "ty-5", kind: "text", text: "We'll be in touch today!" },
  ]);
});

test("submissions are newest first, answers in Question position order", () => {
  const db = createInMemoryStore();
  const submissions = readFormSubmissions(db, "contact-us");
  assert.deepEqual(
    submissions.map((s) => s.id),
    [NEWEST_SEEDED, MIDDLE_SEEDED, OLDEST_SEEDED],
  );
  assert.deepEqual(submissions[0], {
    id: NEWEST_SEEDED,
    createdAt: "2026-12-01T11:05:00.000Z",
    answers: [
      { questionId: "q-name", prompt: "Your name", value: "Samira Benali" },
      { questionId: "q-message", prompt: "Your message", value: "We would like a quote for the spring catalog." },
      { questionId: "q-heard", prompt: "How you heard about us", value: "Social media" },
      { questionId: "q-email", prompt: "Your email", value: "samira@example.com" },
    ],
  });
});

test("submissions with equal created_at fall back to rowid DESC", () => {
  const db = createInMemoryStore();
  const insertSubmission = db.prepare(
    "INSERT INTO submission (id, form_id, created_at) VALUES (?, 'contact-us', '2027-01-01T00:00:00.000Z')",
  );
  const insertAnswer = db.prepare(
    "INSERT INTO answer (id, submission_id, question_id, value) VALUES (?, ?, 'q-name', ?)",
  );
  insertSubmission.run("sub-tie-first");
  insertAnswer.run("a-tie-first", "sub-tie-first", "Inserted first");
  insertSubmission.run("sub-tie-second");
  insertAnswer.run("a-tie-second", "sub-tie-second", "Inserted second");

  assert.deepEqual(
    readFormSubmissions(db, "contact-us").slice(0, 2).map((s) => s.id),
    ["sub-tie-second", "sub-tie-first"],
  );
});

// DOMAIN PRESERVATION PIN: answers show the LIVE Question prompt joined
// at read time, not a prompt snapshot from submit time. Renaming the
// Question renames the prompt above its old answers. This behavior is
// deliberate for this phase — do not change it to snapshots here.
test("submission answers display the LIVE Question prompt, not a snapshot", () => {
  const db = createInMemoryStore();
  db.prepare("UPDATE question SET prompt = 'Your full name' WHERE id = 'q-name'").run();

  const [newest] = readFormSubmissions(db, "contact-us");
  assert.equal(newest?.answers[0]?.prompt, "Your full name");
  assert.equal(newest?.answers[0]?.value, "Samira Benali");

  const one = readFormSubmission(db, "contact-us", OLDEST_SEEDED);
  assert.equal(one?.answers[0]?.prompt, "Your full name");
});

test("public slice is title + Questions only, null for a missing Form", () => {
  const db = createInMemoryStore();
  const form = readPublicForm(db, "contact-us");
  assert.deepEqual(Object.keys(form ?? {}).sort(), ["id", "questions", "title"]);
  assert.equal(form?.title, "Contact us");
  assert.equal(form?.questions.length, 4);
  assert.equal(readPublicForm(db, "no-such-form"), null);
});

test("full slice composes every slice, null for a missing Form", () => {
  const db = createInMemoryStore();
  const form = readFullForm(db, "contact-us");
  assert.deepEqual(Object.keys(form ?? {}).sort(), [
    "id",
    "questions",
    "submissions",
    "thankYou",
    "title",
  ]);
  assert.equal(form?.questions.length, 4);
  assert.equal(form?.thankYou.length, 5);
  assert.equal(form?.submissions.length, 3);
  assert.equal(readFullForm(db, "no-such-form"), null);
});

test("one-submission slice returns only the asked Submission, answers ordered", () => {
  const db = createInMemoryStore();
  const submission = readFormSubmission(db, "contact-us", MIDDLE_SEEDED);
  assert.equal(submission?.id, MIDDLE_SEEDED);
  assert.deepEqual(
    submission?.answers.map((a) => a.questionId),
    ["q-name", "q-message", "q-heard", "q-email"],
  );
  assert.equal(readFormSubmission(db, "contact-us", "sub-nope"), null);
  assert.equal(readFormSubmission(db, "no-such-form", MIDDLE_SEEDED), null);
});

test("thanks slice pairs the asked Submission with title and Thank-you page", () => {
  const db = createInMemoryStore();
  const found = readThankYouSubmission(db, "contact-us", NEWEST_SEEDED);
  assert.equal(found?.id, "contact-us");
  assert.equal(found?.title, "Contact us");
  assert.equal(found?.thankYou.length, 5);
  assert.equal(found?.submission.id, NEWEST_SEEDED);
  // No Questions/Submissions collections ride along.
  assert.equal("questions" in (found ?? {}), false);
  assert.equal("submissions" in (found ?? {}), false);

  assert.equal(readThankYouSubmission(db, "contact-us", "sub-nope"), null);
  assert.equal(readThankYouSubmission(db, "no-such-form", NEWEST_SEEDED), null);

  // A Submission belonging to another Form is not this Form's.
  db.prepare("INSERT INTO form (id, title) VALUES ('other', 'Other')").run();
  assert.equal(readThankYouSubmission(db, "other", NEWEST_SEEDED), null);
});
