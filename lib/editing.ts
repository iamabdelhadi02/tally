import { getDb, type Store } from "./db.ts";
import { redirectTo, readSession, sessionCookie } from "./session.ts";
import { minOptions, type QuestionKind } from "./submission.ts";
import {
  addThankYouBreak as addThankYouBreakInStore,
  addThankYouMention as addThankYouMentionInStore,
  addThankYouText as addThankYouTextInStore,
  deleteMentionsForQuestion as deleteMentionsForQuestionInStore,
  removeThankYouBlock as removeThankYouBlockInStore,
  removeThankYouPage as removeThankYouPageInStore,
  updateThankYouText as updateThankYouTextInStore,
} from "./thank-you.ts";

// Editor mutations, deepened behind one seam. This module owns the whole
// authenticated-mutation pipeline for the builder — Account guard ->
// FormData parse -> apply the mutation -> saved/refused outcome — for
// all 18 mutations. Route files are now thin adapters that hand the
// Request and the path ids to handleEdit (the adapter side below) and
// return its redirect; they hold no guard, parse, or outcome logic.
//
// Three layers, one module:
//   - parseEdit: turns posted entries + the target ids into a typed
//     EditCommand. Field semantics are preserved exactly from the old
//     routes (`String(values.get(name) ?? "")`, required is "true").
//   - applyEdit: the store-taking core. It re-checks the Account
//     (unknown session -> unauthenticated, nothing applied), applies
//     the mutation through the store functions below (Thank-you block
//     transitions delegate to lib/thank-you.ts, which owns that
//     lifecycle), and maps the result to one EditOutcome carrying the
//     redirect pathname, saved search, refusal reason, and anchor.
//   - handleEdit: the HTTP adapter. It resolves the Account from the
//     request's session cookie BEFORE reading the body (as the old
//     routes guarded before parsing), parses, applies, and renders
//     the outcome as a 303 redirect via redirectTo (the single shared
//     URL builder in lib/session.ts, also used by the sign-in/out and
//     Respondent-submission adapters). Saved/refused URL building
//     (the old savedTo/refusedTo in session.ts) lives only here now.
//
// The refusal vocabulary is defined once, below, and the builder
// pages consume it (editRefusals / isEditRefusal) instead of matching
// invented strings. The wire values are unchanged — builder, routes
// (through outcomes), and e2e all observe the same ?refused= strings.
//
// PRESERVED BEHAVIOR (deliberate, do not "fix" in passing): five
// mutations historically discarded their result and always reported
// saved — move (also a no-op on an invalid direction), required,
// question-remove, submission-delete, and form delete-confirm
// (which redirects to the list with no ?saved= at all). applyEdit
// keeps mapping those to a saved outcome, so user-visible behavior
// is unchanged; the store functions still return honest booleans
// (deleteSubmission is normalized from void to boolean) for callers
// and tests that care.
//
// This module imports no Next.js APIs: the adapter uses the standard
// web Request/Response (route handlers accept them), so the core is
// importable by plain-node unit tests through an injected store,
// exactly like lib/submission.ts / lib/thank-you.ts. lib/service.ts
// keeps store-free facades over the store functions below so its
// external interface is unchanged.

// ---------------------------------------------------------------------
// Refusal vocabulary — the one home for ?refused= values. The builder
// screens compare the query value through isEditRefusal against these
// constants; applyEdit stamps them into refused outcomes.

export const editRefusals = {
  title: "title",
  prompt: "prompt",
  question: "question",
  minOptions: "min-options",
  optionLabel: "option-label",
  thankYouText: "thank-you-text",
  thankYou: "thank-you",
} as const;

export type EditRefusal = (typeof editRefusals)[keyof typeof editRefusals];

const editRefusalValues: ReadonlySet<string> = new Set(Object.values(editRefusals));

export function isEditRefusal(value: string | undefined): value is EditRefusal {
  return value !== undefined && editRefusalValues.has(value);
}

// ---------------------------------------------------------------------
// Commands and outcomes.

// What a route hands the adapter: which mutation, and the path ids.
// Posted field values are parsed inside the module, never by routes.
export type EditTarget =
  | { kind: "createForm" }
  | { kind: "updateFormTitle"; formId: string }
  | { kind: "deleteForm"; formId: string }
  | { kind: "addQuestion"; formId: string }
  | { kind: "updateQuestionPrompt"; formId: string; questionId: string }
  | { kind: "setQuestionRequired"; formId: string; questionId: string }
  | { kind: "moveQuestion"; formId: string; questionId: string }
  | { kind: "removeQuestion"; formId: string; questionId: string }
  | { kind: "addOption"; formId: string; questionId: string }
  | { kind: "updateOptionLabel"; formId: string; questionId: string; optionId: string }
  | { kind: "removeOption"; formId: string; questionId: string; optionId: string }
  | { kind: "deleteSubmission"; formId: string; submissionId: string }
  | { kind: "addThankYouText"; formId: string }
  | { kind: "updateThankYouText"; formId: string; blockId: string }
  | { kind: "addThankYouMention"; formId: string }
  | { kind: "addThankYouBreak"; formId: string }
  | { kind: "removeThankYouBlock"; formId: string; blockId: string }
  | { kind: "removeThankYouPage"; formId: string };

// A parsed edit: the target plus the posted field values, typed.
// `direction` and the Question `kind` stay raw strings here — their
// validation is part of applying the edit, as it was in the routes.
export type EditCommand =
  | { kind: "createForm"; title: string }
  | { kind: "updateFormTitle"; formId: string; title: string }
  | { kind: "deleteForm"; formId: string }
  | { kind: "addQuestion"; formId: string; questionKind: string }
  | { kind: "updateQuestionPrompt"; formId: string; questionId: string; prompt: string }
  | { kind: "setQuestionRequired"; formId: string; questionId: string; required: boolean }
  | { kind: "moveQuestion"; formId: string; questionId: string; direction: string }
  | { kind: "removeQuestion"; formId: string; questionId: string }
  | { kind: "addOption"; formId: string; questionId: string }
  | { kind: "updateOptionLabel"; formId: string; questionId: string; optionId: string; label: string }
  | { kind: "removeOption"; formId: string; questionId: string; optionId: string }
  | { kind: "deleteSubmission"; formId: string; submissionId: string }
  | { kind: "addThankYouText"; formId: string; text: string }
  | { kind: "updateThankYouText"; formId: string; blockId: string; text: string }
  | { kind: "addThankYouMention"; formId: string; mentionQuestionId: string }
  | { kind: "addThankYouBreak"; formId: string }
  | { kind: "removeThankYouBlock"; formId: string; blockId: string }
  | { kind: "removeThankYouPage"; formId: string };

// The one outcome shape every mutation resolves to. `search` is the
// exact query string for saved/unauthenticated outcomes; a refused
// outcome's search is derived from its reason (`?refused=<reason>`)
// by the adapter, so the vocabulary is encoded in exactly one place
// per arm. `anchor` is the in-page section the editor returns to.
export type EditOutcome =
  | { kind: "unauthenticated"; pathname: "/"; search: "" }
  | { kind: "saved"; pathname: string; search: string; anchor?: string }
  | { kind: "refused"; reason: EditRefusal; pathname: string; anchor?: string };

// ---------------------------------------------------------------------
// Parsing. First value wins, mirroring FormData.get; a missing field
// reads as "" and a non-string field stringifies, exactly as the old
// routes' `String(formData.get(name) ?? "")` did.

export type EditEntries = Iterable<readonly [string, unknown]>;

export function parseEdit(target: EditTarget, entries: EditEntries): EditCommand {
  const first = new Map<string, unknown>();
  for (const [name, value] of entries) {
    if (!first.has(name)) first.set(name, value);
  }
  const field = (name: string): string => String(first.get(name) ?? "");

  switch (target.kind) {
    case "createForm":
      return { kind: "createForm", title: field("title") };
    case "updateFormTitle":
      return { ...target, title: field("title") };
    case "deleteForm":
      return { ...target };
    case "addQuestion":
      return { ...target, questionKind: field("kind") };
    case "updateQuestionPrompt":
      return { ...target, prompt: field("prompt") };
    case "setQuestionRequired":
      return { ...target, required: field("required") === "true" };
    case "moveQuestion":
      return { ...target, direction: field("direction") };
    case "removeQuestion":
      return { ...target };
    case "addOption":
      return { ...target };
    case "updateOptionLabel":
      return { ...target, label: field("label") };
    case "removeOption":
      return { ...target };
    case "deleteSubmission":
      return { ...target };
    case "addThankYouText":
      return { ...target, text: field("text") };
    case "updateThankYouText":
      return { ...target, text: field("text") };
    case "addThankYouMention":
      return { kind: "addThankYouMention", formId: target.formId, mentionQuestionId: field("questionId") };
    case "addThankYouBreak":
      return { ...target };
    case "removeThankYouBlock":
      return { ...target };
    case "removeThankYouPage":
      return { ...target };
  }
}

// ---------------------------------------------------------------------
// Store mutations. Moved verbatim from lib/service.ts (which keeps
// store-free facades over these); boolean/string/null returns are
// preserved here — normalizing them into outcomes is applyEdit's job.

export const addableKinds: QuestionKind[] = [
  "short_text",
  "long_text",
  "single_choice",
  "email",
];

const defaultPrompts: Record<QuestionKind, string> = {
  short_text: "Short text question",
  long_text: "Long text question",
  single_choice: "Single choice question",
  email: "Email question",
};

function nonBlank(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function formExists(db: Store, formId: string): boolean {
  const row = db.prepare("SELECT id FROM form WHERE id = ?").get(formId) as
    | { id: string }
    | undefined;
  return row !== undefined;
}

function withTransaction(db: Store, run: () => void) {
  db.exec("BEGIN");
  try {
    run();
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function createForm(db: Store, title: string): string | null {
  const trimmed = nonBlank(title);
  if (trimmed === null) return null;
  const id = `form-${crypto.randomUUID()}`;
  db.prepare("INSERT INTO form (id, title) VALUES (?, ?)").run(id, trimmed);
  return id;
}

// Deleting a Form removes everything that belongs to it — its Questions
// (and their Options), its Submissions (and their answers), its
// Thank-you page — so its public link stops opening anything.
export function deleteForm(db: Store, formId: string): boolean {
  if (!formExists(db, formId)) return false;
  let removed = false;
  withTransaction(db, () => {
    db.prepare(
      `DELETE FROM answer
       WHERE submission_id IN (SELECT id FROM submission WHERE form_id = ?)
          OR question_id IN (SELECT id FROM question WHERE form_id = ?)`,
    ).run(formId, formId);
    removeThankYouPageInStore(db, formId);
    db.prepare("DELETE FROM option WHERE question_id IN (SELECT id FROM question WHERE form_id = ?)").run(
      formId,
    );
    db.prepare("DELETE FROM submission_draft WHERE form_id = ?").run(formId);
    db.prepare("DELETE FROM submission WHERE form_id = ?").run(formId);
    db.prepare("DELETE FROM question WHERE form_id = ?").run(formId);
    removed = db.prepare("DELETE FROM form WHERE id = ?").run(formId).changes > 0;
  });
  return removed;
}

export function updateFormTitle(db: Store, formId: string, title: string): boolean {
  const trimmed = nonBlank(title);
  if (trimmed === null) return false;
  const result = db
    .prepare("UPDATE form SET title = ? WHERE id = ?")
    .run(trimmed, formId);
  return result.changes > 0;
}

export function addQuestion(db: Store, formId: string, kind: string): string | null {
  if (!(addableKinds as string[]).includes(kind)) return null;
  const questionKind = kind as QuestionKind;
  if (!formExists(db, formId)) return null;
  const next = db
    .prepare("SELECT COALESCE(MAX(position), 0) + 1 AS position FROM question WHERE form_id = ?")
    .get(formId) as { position: number };
  const id = `q-${crypto.randomUUID()}`;
  db.prepare(
    "INSERT INTO question (id, form_id, position, prompt, kind, required) VALUES (?, ?, ?, ?, ?, 0)",
  ).run(id, formId, next.position, defaultPrompts[questionKind], questionKind);
  if (questionKind === "single_choice") {
    const insertOption = db.prepare(
      "INSERT INTO option (id, question_id, position, label) VALUES (?, ?, ?, ?)",
    );
    for (let n = 1; n <= minOptions; n += 1) {
      insertOption.run(`o-${crypto.randomUUID()}`, id, n, `Option ${n}`);
    }
  }
  return id;
}

export function updateQuestionPrompt(
  db: Store,
  formId: string,
  questionId: string,
  prompt: string,
): boolean {
  const trimmed = nonBlank(prompt);
  if (trimmed === null) return false;
  const result = db
    .prepare("UPDATE question SET prompt = ? WHERE id = ? AND form_id = ?")
    .run(trimmed, questionId, formId);
  return result.changes > 0;
}

export function setQuestionRequired(
  db: Store,
  formId: string,
  questionId: string,
  required: boolean,
): boolean {
  const result = db
    .prepare("UPDATE question SET required = ? WHERE id = ? AND form_id = ?")
    .run(required ? 1 : 0, questionId, formId);
  return result.changes > 0;
}

export function removeQuestion(db: Store, formId: string, questionId: string): boolean {
  const existing = db
    .prepare("SELECT id FROM question WHERE id = ? AND form_id = ?")
    .get(questionId, formId) as { id: string } | undefined;
  if (!existing) return false;
  withTransaction(db, () => {
    db.prepare("DELETE FROM answer WHERE question_id = ?").run(questionId);
    db.prepare("DELETE FROM option WHERE question_id = ?").run(questionId);
    deleteMentionsForQuestionInStore(db, formId, questionId);
    db.prepare("DELETE FROM question WHERE id = ?").run(questionId);
  });
  return true;
}

export function moveQuestion(
  db: Store,
  formId: string,
  questionId: string,
  direction: "earlier" | "later",
): boolean {
  const rows = db
    .prepare("SELECT id, position FROM question WHERE form_id = ? ORDER BY position, rowid")
    .all(formId) as { id: string; position: number }[];
  const index = rows.findIndex((row) => row.id === questionId);
  if (index < 0) return false;
  const otherIndex = direction === "earlier" ? index - 1 : index + 1;
  const current = rows[index];
  const other = rows[otherIndex];
  if (!current || !other) return false;
  withTransaction(db, () => {
    db.prepare("UPDATE question SET position = ? WHERE id = ?").run(other.position, current.id);
    db.prepare("UPDATE question SET position = ? WHERE id = ?").run(current.position, other.id);
  });
  return true;
}

function isSingleChoiceQuestion(db: Store, formId: string, questionId: string): boolean {
  const row = db
    .prepare("SELECT kind FROM question WHERE id = ? AND form_id = ?")
    .get(questionId, formId) as { kind: QuestionKind } | undefined;
  return row?.kind === "single_choice";
}

export function addOption(db: Store, formId: string, questionId: string): string | null {
  if (!isSingleChoiceQuestion(db, formId, questionId)) return null;
  const rows = db
    .prepare("SELECT position, label FROM option WHERE question_id = ? ORDER BY position")
    .all(questionId) as { position: number; label: string }[];
  let n = rows.length + 1;
  const labels = new Set(rows.map((row) => row.label));
  while (labels.has(`Option ${n}`)) n += 1;
  const label = `Option ${n}`;
  const next = rows.reduce((max, row) => Math.max(max, row.position), 0) + 1;
  const id = `o-${crypto.randomUUID()}`;
  db.prepare("INSERT INTO option (id, question_id, position, label) VALUES (?, ?, ?, ?)").run(
    id,
    questionId,
    next,
    label,
  );
  return id;
}

export function updateOptionLabel(
  db: Store,
  formId: string,
  questionId: string,
  optionId: string,
  label: string,
): boolean {
  const trimmed = nonBlank(label);
  if (trimmed === null || !isSingleChoiceQuestion(db, formId, questionId)) return false;
  const result = db
    .prepare("UPDATE option SET label = ? WHERE id = ? AND question_id = ?")
    .run(trimmed, optionId, questionId);
  return result.changes > 0;
}

export function removeOption(
  db: Store,
  formId: string,
  questionId: string,
  optionId: string,
): boolean {
  if (!isSingleChoiceQuestion(db, formId, questionId)) return false;
  const count = db
    .prepare("SELECT COUNT(*) AS n FROM option WHERE question_id = ?")
    .get(questionId) as { n: number };
  if (count.n <= minOptions) return false;
  const result = db
    .prepare("DELETE FROM option WHERE id = ? AND question_id = ?")
    .run(optionId, questionId);
  return result.changes > 0;
}

// Normalized behind the editing module: the old service function
// returned void and the route always reported saved. It now returns
// whether a Submission was deleted; applyEdit still reports saved
// either way (preserved behavior, see the header).
export function deleteSubmission(db: Store, formId: string, submissionId: string): boolean {
  const existing = db
    .prepare("SELECT id FROM submission WHERE id = ? AND form_id = ?")
    .get(submissionId, formId) as { id: string } | undefined;
  if (!existing) return false;

  withTransaction(db, () => {
    db.prepare("DELETE FROM answer WHERE submission_id = ?").run(submissionId);
    db.prepare("DELETE FROM submission WHERE id = ?").run(submissionId);
  });
  return true;
}

// ---------------------------------------------------------------------
// Applying. The Account check runs first: no Account, no edit — the
// outcome is unauthenticated before any mutation is attempted.

function accountExists(db: Store, accountId: string | null): boolean {
  if (!accountId) return false;
  const row = db
    .prepare("SELECT id FROM account WHERE id = ?")
    .get(accountId) as { id: string } | undefined;
  return row !== undefined;
}

function saved(pathname: string, anchor?: string, search = "?saved=1"): EditOutcome {
  return anchor === undefined
    ? { kind: "saved", pathname, search }
    : { kind: "saved", pathname, search, anchor };
}

function refused(pathname: string, reason: EditRefusal, anchor?: string): EditOutcome {
  return anchor === undefined
    ? { kind: "refused", reason, pathname }
    : { kind: "refused", reason, pathname, anchor };
}

export function applyEdit(db: Store, accountId: string | null, command: EditCommand): EditOutcome {
  if (!accountExists(db, accountId)) {
    return { kind: "unauthenticated", pathname: "/", search: "" };
  }

  const formPath = (formId: string) => `/forms/${formId}`;
  const questionAnchor = (questionId: string) => `question-${questionId}`;

  switch (command.kind) {
    case "createForm": {
      const id = createForm(db, command.title);
      if (!id) return refused("/forms/new", editRefusals.title);
      return saved(formPath(id), undefined, "?saved=created");
    }
    case "updateFormTitle": {
      return updateFormTitle(db, command.formId, command.title)
        ? saved(formPath(command.formId))
        : refused(formPath(command.formId), editRefusals.title);
    }
    case "deleteForm": {
      // Preserved: the result was discarded; always the list, no ?saved=.
      deleteForm(db, command.formId);
      return saved("/forms", undefined, "");
    }
    case "addQuestion": {
      const added = addQuestion(db, command.formId, command.questionKind);
      if (!added) return refused(formPath(command.formId), editRefusals.question, "questions");
      return saved(formPath(command.formId), questionAnchor(added));
    }
    case "updateQuestionPrompt": {
      return updateQuestionPrompt(db, command.formId, command.questionId, command.prompt)
        ? saved(formPath(command.formId), questionAnchor(command.questionId))
        : refused(formPath(command.formId), editRefusals.prompt, questionAnchor(command.questionId));
    }
    case "setQuestionRequired": {
      // Preserved: the result was discarded; always saved.
      setQuestionRequired(db, command.formId, command.questionId, command.required);
      return saved(formPath(command.formId), questionAnchor(command.questionId));
    }
    case "moveQuestion": {
      // Preserved: an unrecognized direction never called the store,
      // and a failed move was still reported saved.
      if (command.direction === "earlier" || command.direction === "later") {
        moveQuestion(db, command.formId, command.questionId, command.direction);
      }
      return saved(formPath(command.formId), questionAnchor(command.questionId));
    }
    case "removeQuestion": {
      // Preserved: the result was discarded; always saved.
      removeQuestion(db, command.formId, command.questionId);
      return saved(formPath(command.formId), "questions");
    }
    case "addOption": {
      return addOption(db, command.formId, command.questionId)
        ? saved(formPath(command.formId), questionAnchor(command.questionId))
        : refused(formPath(command.formId), editRefusals.question, questionAnchor(command.questionId));
    }
    case "updateOptionLabel": {
      return updateOptionLabel(db, command.formId, command.questionId, command.optionId, command.label)
        ? saved(formPath(command.formId), questionAnchor(command.questionId))
        : refused(formPath(command.formId), editRefusals.optionLabel, questionAnchor(command.questionId));
    }
    case "removeOption": {
      return removeOption(db, command.formId, command.questionId, command.optionId)
        ? saved(formPath(command.formId), questionAnchor(command.questionId))
        : refused(formPath(command.formId), editRefusals.minOptions, questionAnchor(command.questionId));
    }
    case "deleteSubmission": {
      // Preserved: always saved (the store result is normalized to
      // boolean inside deleteSubmission but still discarded here).
      deleteSubmission(db, command.formId, command.submissionId);
      return saved(formPath(command.formId), "submissions");
    }
    case "addThankYouText": {
      return addThankYouTextInStore(db, command.formId, command.text)
        ? saved(formPath(command.formId), "thank-you")
        : refused(formPath(command.formId), editRefusals.thankYouText, "thank-you");
    }
    case "updateThankYouText": {
      return updateThankYouTextInStore(db, command.formId, command.blockId, command.text)
        ? saved(formPath(command.formId), "thank-you")
        : refused(formPath(command.formId), editRefusals.thankYouText, "thank-you");
    }
    case "addThankYouMention": {
      return addThankYouMentionInStore(db, command.formId, command.mentionQuestionId)
        ? saved(formPath(command.formId), "thank-you")
        : refused(formPath(command.formId), editRefusals.thankYou, "thank-you");
    }
    case "addThankYouBreak": {
      return addThankYouBreakInStore(db, command.formId)
        ? saved(formPath(command.formId), "thank-you")
        : refused(formPath(command.formId), editRefusals.thankYou, "thank-you");
    }
    case "removeThankYouBlock": {
      return removeThankYouBlockInStore(db, command.formId, command.blockId)
        ? saved(formPath(command.formId), "thank-you")
        : refused(formPath(command.formId), editRefusals.thankYou, "thank-you");
    }
    case "removeThankYouPage": {
      return removeThankYouPageInStore(db, command.formId)
        ? saved(formPath(command.formId), "thank-you")
        : refused(formPath(command.formId), editRefusals.thankYou, "thank-you");
    }
  }
}

// ---------------------------------------------------------------------
// HTTP adapter side. Routes call handleEdit and return its Response.
// The Account is resolved from the request's session cookie (the same
// cookie lib/service.ts's currentAccount reads for pages) before the
// body is touched; applyEdit then re-verifies the Account row in the
// store. The production store is resolved here; tests inject one.

function accountIdFromRequest(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() !== sessionCookie.name) continue;
    const raw = part.slice(eq + 1).trim();
    let value = raw;
    try {
      value = decodeURIComponent(raw);
    } catch {
      // Keep the raw value; readSession will refuse a malformed token.
    }
    return readSession(value);
  }
  return null;
}

function responseForEdit(request: Request, outcome: EditOutcome): Response {
  const search =
    outcome.kind === "refused" ? `?refused=${outcome.reason}` : outcome.search;
  const url = redirectTo(request, outcome.pathname, search);
  const anchor = outcome.kind === "unauthenticated" ? undefined : outcome.anchor;
  if (anchor) url.hash = anchor;
  return Response.redirect(url, 303);
}

export async function handleEdit(
  request: Request,
  target: EditTarget,
  db: Store = getDb(),
): Promise<Response> {
  const accountId = accountIdFromRequest(request);
  if (!accountId) {
    return responseForEdit(request, { kind: "unauthenticated", pathname: "/", search: "" });
  }
  const formData = await request.formData();
  const command = parseEdit(target, formData.entries());
  return responseForEdit(request, applyEdit(db, accountId, command));
}
