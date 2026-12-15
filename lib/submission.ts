import type { Store } from "./db.ts";
import {
  readFormHeader,
  readFormQuestions,
  type FormQuestion,
} from "./form-reading.ts";

// Submission acceptance, deepened: this module owns accept-or-refuse for a
// Respondent's Submission and the draft round-trip for a refused one — the
// single pass over the posted entries, refusal precedence, the draft token
// format check, the 10-minute TTL purge, payload sanitization on take, and
// resolving a Single choice's typed value back to its Option id. Callers
// receive the store handle (see lib/db.ts); this module never creates one,
// and nothing here is exposed on the Service's external interface beyond
// the facades in lib/service.ts.

export type QuestionKind = "short_text" | "long_text" | "single_choice" | "email";

// A Single choice keeps at least this many Options, while the Account
// edits and when a Respondent submits (spec #1).
export const minOptions = 2;

export type SubmissionRefusalReason =
  | "required"
  | "email"
  | "choice"
  | "options"
  | "no_questions";

export type SubmissionRefusal = {
  questionId: string;
  reason: SubmissionRefusalReason;
};

export type SubmissionOutcome =
  | { ok: true; submissionId: string }
  | { ok: false; refusals: SubmissionRefusal[]; draftId: string | null };

export type SubmissionDraft = {
  values: Record<string, string>;
  refusals: SubmissionRefusal[];
};

// One pass over the posted entries: the per-Question value lists used for
// acceptance and the first-value typed record kept for a refused draft are
// built together. Non-string entries (files) are ignored, exactly as the
// route handler ignored them before this module existed.
export type SubmissionEntries = Iterable<readonly [string, unknown]>;

// Acceptance reads Questions through the form-reading seam (Questions
// only — never Thank-you blocks or Submissions). The prompt rides along
// unused; acceptance is about kind/required/options.
type AcceptanceQuestion = FormQuestion;

const DRAFT_TTL_MS = 10 * 60 * 1000;
const DRAFT_ID_PATTERN = /^draft-[0-9a-f-]{36}$/;

const refusalReasons: Record<SubmissionRefusalReason, true> = {
  required: true,
  email: true,
  choice: true,
  options: true,
  no_questions: true,
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The Form's Questions and Options as acceptance needs them, or null when
// the Form does not exist.
function readAcceptanceQuestions(db: Store, formId: string): AcceptanceQuestion[] | null {
  if (!readFormHeader(db, formId)) return null;
  return readFormQuestions(db, formId);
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

// The public form sends the Option's id; a label is also accepted so a
// directly posted label still resolves to that one Option. The stored
// answer is the Option's label.
function resolveChoiceLabel(question: AcceptanceQuestion, value: string): string | null {
  return (
    question.options.find((option) => option.id === value)?.label ??
    (question.options.some((option) => option.label === value) ? value : null)
  );
}

function resolveChoiceId(question: AcceptanceQuestion, value: string): string | null {
  return (
    question.options.find((option) => option.id === value)?.id ??
    question.options.find((option) => option.label === value)?.id ??
    null
  );
}

// A refused Submission redirects with only this opaque token. The typed
// answers and refusal reasons wait in the store for one page load, so
// personal answers never appear in browser history, logs or Referer.
// Saving a draft first purges drafts past the 10-minute TTL.
function saveDraft(db: Store, formId: string, draft: SubmissionDraft): string {
  const id = `draft-${crypto.randomUUID()}`;
  const now = new Date();
  db.prepare("DELETE FROM submission_draft WHERE created_at < ?").run(
    new Date(now.getTime() - DRAFT_TTL_MS).toISOString(),
  );
  db.prepare(
    "INSERT INTO submission_draft (id, form_id, payload, created_at) VALUES (?, ?, ?, ?)",
  ).run(id, formId, JSON.stringify(draft), now.toISOString());
  return id;
}

// Accept or refuse one Submission attempt. Returns null when the Form does
// not exist. On refusal the typed answers are kept as a draft and only its
// opaque token comes back, for the redirect URL. Refusal precedence per
// Question is preserved exactly: options > choice > required > email.
export function acceptSubmission(
  db: Store,
  formId: string,
  entries: SubmissionEntries,
): SubmissionOutcome | null {
  const supplied = new Map<string, string[]>();
  const typed: Record<string, string> = {};
  for (const [name, value] of entries) {
    if (typeof value !== "string") continue;
    const list = supplied.get(name) ?? [];
    list.push(value);
    supplied.set(name, list);
    if (value !== "" && !Object.hasOwn(typed, name)) typed[name] = value;
  }

  const questions = readAcceptanceQuestions(db, formId);
  if (!questions) return null;

  if (questions.length === 0) {
    const refusals: SubmissionRefusal[] = [{ questionId: "", reason: "no_questions" }];
    const draftId = saveDraft(db, formId, { values: typed, refusals });
    return { ok: false, refusals, draftId };
  }

  const refusals: SubmissionRefusal[] = [];
  const answers: { questionId: string; value: string }[] = [];

  for (const question of questions) {
    const values = supplied.get(question.id) ?? [];
    if (question.kind === "single_choice") {
      const chosen = values.filter((value) => value.trim() !== "");
      const resolved = chosen.length === 1 ? resolveChoiceLabel(question, chosen[0] ?? "") : null;
      if (question.options.length < minOptions) {
        refusals.push({ questionId: question.id, reason: "options" });
      } else if (chosen.length > 1 || (chosen.length === 1 && resolved === null)) {
        refusals.push({ questionId: question.id, reason: "choice" });
      } else if (chosen.length === 0 && question.required) {
        refusals.push({ questionId: question.id, reason: "required" });
      }
      answers.push({ questionId: question.id, value: resolved ?? "" });
      continue;
    }

    const value = (values[0] ?? "").trim();
    if (question.required && value === "") {
      refusals.push({ questionId: question.id, reason: "required" });
    } else if (question.kind === "email" && value !== "" && !emailPattern.test(value)) {
      refusals.push({ questionId: question.id, reason: "email" });
    }
    answers.push({ questionId: question.id, value });
  }

  if (refusals.length > 0) {
    const draftId = saveDraft(db, formId, { values: typed, refusals });
    return { ok: false, refusals, draftId };
  }

  const submissionId = `sub-${crypto.randomUUID()}`;
  withTransaction(db, () => {
    db.prepare("INSERT INTO submission (id, form_id, created_at) VALUES (?, ?, ?)").run(
      submissionId,
      formId,
      new Date().toISOString(),
    );
    const insertAnswer = db.prepare(
      "INSERT INTO answer (id, submission_id, question_id, value) VALUES (?, ?, ?, ?)",
    );
    for (const answer of answers) {
      insertAnswer.run(`a-${crypto.randomUUID()}`, submissionId, answer.questionId, answer.value);
    }
  });

  return { ok: true, submissionId };
}

// Take a refused Submission's draft for one page load: the token's format
// is checked, the row is deleted as it is read, and the payload is
// sanitized — string values only, known refusal reasons only, refusals
// only for Questions still on the Form (a no_questions refusal belongs to
// the empty-Form panel, not to a Question), and a Single choice's typed
// id-or-label resolved to the Option's id so the page compares ids only.
export function takeSubmissionDraft(
  db: Store,
  formId: string,
  draftId: string,
): SubmissionDraft | null {
  if (!DRAFT_ID_PATTERN.test(draftId)) return null;
  const row = db
    .prepare("SELECT payload FROM submission_draft WHERE id = ? AND form_id = ?")
    .get(draftId, formId) as { payload: string } | undefined;
  if (!row) return null;
  db.prepare("DELETE FROM submission_draft WHERE id = ? AND form_id = ?").run(draftId, formId);
  try {
    const parsed = JSON.parse(row.payload) as Partial<SubmissionDraft>;
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.refusals)) return null;
    const values: Record<string, string> = {};
    if (parsed.values && typeof parsed.values === "object") {
      for (const [key, value] of Object.entries(parsed.values)) {
        if (typeof value === "string") values[key] = value;
      }
    }
    const refusals: SubmissionRefusal[] = [];
    for (const entry of parsed.refusals) {
      if (
        entry &&
        typeof entry === "object" &&
        typeof entry.questionId === "string" &&
        typeof entry.reason === "string" &&
        Object.hasOwn(refusalReasons, entry.reason)
      ) {
        refusals.push({
          questionId: entry.questionId,
          reason: entry.reason as SubmissionRefusalReason,
        });
      }
    }

    const questions = readAcceptanceQuestions(db, formId) ?? [];
    const byId = new Map(questions.map((question) => [question.id, question]));
    for (const question of questions) {
      if (question.kind !== "single_choice") continue;
      const typed = values[question.id];
      if (typed === undefined) continue;
      const resolved = resolveChoiceId(question, typed);
      if (resolved !== null) values[question.id] = resolved;
    }
    return {
      values,
      refusals: refusals.filter(
        (entry) => entry.reason !== "no_questions" && byId.has(entry.questionId),
      ),
    };
  } catch {
    return null;
  }
}
