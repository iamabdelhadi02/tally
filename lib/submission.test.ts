import assert from "node:assert/strict";
import { test } from "node:test";
import { createInMemoryStore } from "./db.ts";
import { acceptSubmission, takeSubmissionDraft } from "./submission.ts";

// Fast in-process tests through the deepened submission interface, using
// the internal in-memory store adapter. Each test gets a fresh seeded
// store ("Contact us": q-name required, q-message required, q-heard
// optional single choice o-friend/o-web/o-social, q-email required).

function validEntries(extra: [string, string][] = []): [string, string][] {
  return [
    ["q-name", "Priya Shah"],
    ["q-message", "Hello there"],
    ["q-email", "priya@example.com"],
    ...extra,
  ];
}

function outcomeOf(entries: Iterable<readonly [string, unknown]>, formId = "contact-us") {
  const db = createInMemoryStore();
  return { db, outcome: acceptSubmission(db, formId, entries) };
}

test("required refusals come back per required Question, in Form order", () => {
  const { outcome } = outcomeOf([]);
  assert.deepEqual(outcome, {
    ok: false,
    refusals: [
      { questionId: "q-name", reason: "required" },
      { questionId: "q-message", reason: "required" },
      { questionId: "q-email", reason: "required" },
    ],
    draftId: outcome?.ok === false ? outcome.draftId : null,
  });
  assert.match(
    outcome?.ok === false ? (outcome.draftId ?? "") : "",
    /^draft-[0-9a-f-]{36}$/,
  );
});

test("an invalid Email answer is refused as email, after required passes", () => {
  const { outcome } = outcomeOf([
    ["q-name", "Priya"],
    ["q-message", "Hi"],
    ["q-email", "not-an-email"],
  ]);
  assert.equal(outcome?.ok, false);
  assert.deepEqual(outcome?.ok === false ? outcome.refusals : [], [
    { questionId: "q-email", reason: "email" },
  ]);
});

test("single choice: zero selections is fine when not required", () => {
  const { outcome } = outcomeOf(validEntries());
  assert.equal(outcome?.ok, true);
});

test("single choice: multiple selections are refused as choice", () => {
  const { outcome } = outcomeOf(
    validEntries([
      ["q-heard", "o-friend"],
      ["q-heard", "o-web"],
    ]),
  );
  assert.equal(outcome?.ok, false);
  assert.deepEqual(outcome?.ok === false ? outcome.refusals : [], [
    { questionId: "q-heard", reason: "choice" },
  ]);
});

test("single choice: an unknown selection is refused as choice", () => {
  const { outcome } = outcomeOf(validEntries([["q-heard", "banana"]]));
  assert.equal(outcome?.ok, false);
  assert.deepEqual(outcome?.ok === false ? outcome.refusals : [], [
    { questionId: "q-heard", reason: "choice" },
  ]);
});

test("single choice: a directly posted label resolves to that Option", () => {
  const { db, outcome } = outcomeOf(validEntries([["q-heard", "Web search"]]));
  assert.equal(outcome?.ok, true);
  if (outcome?.ok !== true) return;
  const rows = db
    .prepare("SELECT value FROM answer WHERE submission_id = ? AND question_id = 'q-heard'")
    .all(outcome.submissionId) as { value: string }[];
  assert.deepEqual(rows.map((row) => row.value), ["Web search"]);
});

test("options refusal wins when a Single choice has fewer than two Options", () => {
  const db = createInMemoryStore();
  db.prepare("DELETE FROM option WHERE question_id = 'q-heard' AND id != 'o-friend'").run();
  // Even a valid (or invalid) selection still refuses as options first.
  const outcome = acceptSubmission(db, "contact-us", validEntries([["q-heard", "banana"]]));
  assert.equal(outcome?.ok, false);
  assert.deepEqual(outcome?.ok === false ? outcome.refusals : [], [
    { questionId: "q-heard", reason: "options" },
  ]);
});

test("a Form with no Questions refuses as no_questions", () => {
  const db = createInMemoryStore();
  db.prepare("INSERT INTO form (id, title) VALUES ('empty', 'Empty')").run();
  const outcome = acceptSubmission(db, "empty", []);
  assert.equal(outcome?.ok, false);
  assert.deepEqual(outcome?.ok === false ? outcome.refusals : [], [
    { questionId: "", reason: "no_questions" },
  ]);
});

test("a missing Form accepts nothing and returns null", () => {
  const { outcome } = outcomeOf([], "no-such-form");
  assert.equal(outcome, null);
});

test("success stores every answer with ids, trimmed, choice as its label", () => {
  const { db, outcome } = outcomeOf([
    ["q-name", "  Priya Shah  "],
    ["q-message", "  Hello there "],
    ["q-heard", "o-web"],
    ["q-email", " priya@example.com "],
  ]);
  assert.equal(outcome?.ok, true);
  if (outcome?.ok !== true) return;
  assert.match(outcome.submissionId, /^sub-/);
  const rows = db
    .prepare(
      "SELECT a.id, a.question_id, a.value FROM answer a WHERE a.submission_id = ? ORDER BY a.rowid",
    )
    .all(outcome.submissionId) as { id: string; question_id: string; value: string }[];
  assert.deepEqual(
    rows.map((row) => [row.question_id, row.value]),
    [
      ["q-name", "Priya Shah"],
      ["q-message", "Hello there"],
      ["q-heard", "Web search"],
      ["q-email", "priya@example.com"],
    ],
  );
  for (const row of rows) assert.match(row.id, /^a-/);
});

test("draft round-trip: typed values survive once, choice resolves to its Option id", () => {
  const db = createInMemoryStore();
  const outcome = acceptSubmission(db, "contact-us", [
    // q-name missing -> refused; the rest is kept for one page load.
    ["q-message", "Keep me"],
    ["q-heard", "Web search"],
    ["q-email", "priya@example.com"],
  ]);
  assert.equal(outcome?.ok, false);
  if (outcome?.ok !== false || !outcome.draftId) return;

  const draft = takeSubmissionDraft(db, "contact-us", outcome.draftId);
  assert.deepEqual(draft, {
    values: {
      "q-message": "Keep me",
      "q-heard": "o-web",
      "q-email": "priya@example.com",
    },
    refusals: [{ questionId: "q-name", reason: "required" }],
  });

  // One page load only: the draft is gone once taken.
  assert.equal(takeSubmissionDraft(db, "contact-us", outcome.draftId), null);
});

test("take rejects malformed tokens", () => {
  const db = createInMemoryStore();
  for (const token of ["", "draft-nope", "nope", "draft-123", "draft-zzzzzzzz-zzzz-zzzz-zzzz-zzzzzzzzzzzz"]) {
    assert.equal(takeSubmissionDraft(db, "contact-us", token), null, token);
  }
  // Well-formed but unknown, and well-formed for another Form.
  assert.equal(
    takeSubmissionDraft(db, "contact-us", "draft-11111111-2222-3333-4444-555555555555"),
    null,
  );
});

test("take sanitizes the payload: unknown reasons and stale Questions drop out", () => {
  const db = createInMemoryStore();
  const draftId = "draft-11111111-2222-3333-4444-555555555555";
  db.prepare(
    "INSERT INTO submission_draft (id, form_id, payload, created_at) VALUES (?, ?, ?, ?)",
  ).run(
    draftId,
    "contact-us",
    JSON.stringify({
      values: { "q-name": 42, "q-message": "Kept", "q-heard": "A friend" },
      refusals: [
        { questionId: "q-name", reason: "required" },
        { questionId: "", reason: "no_questions" },
        { questionId: "q-gone", reason: "required" },
        { questionId: "q-email", reason: "bogus" },
      ],
    }),
    new Date().toISOString(),
  );
  assert.deepEqual(takeSubmissionDraft(db, "contact-us", draftId), {
    values: { "q-message": "Kept", "q-heard": "o-friend" },
    refusals: [{ questionId: "q-name", reason: "required" }],
  });
});

test("saving a draft purges drafts past the 10-minute TTL", () => {
  const db = createInMemoryStore();
  const first = acceptSubmission(db, "contact-us", []);
  assert.equal(first?.ok, false);
  if (first?.ok !== false || !first.draftId) return;
  const old = new Date(Date.now() - 11 * 60 * 1000).toISOString();
  db.prepare("UPDATE submission_draft SET created_at = ? WHERE id = ?").run(old, first.draftId);

  const second = acceptSubmission(db, "contact-us", []);
  assert.equal(second?.ok, false);
  assert.equal(takeSubmissionDraft(db, "contact-us", first.draftId), null);
});
