import { cookies } from "next/headers";
import { getDb } from "./db";
import { verifyPassword } from "./passwords";
import { readSession } from "./session";

type AccountRow = { id: string; email: string; password_hash: string };

export function authenticate(email: string, password: string) {
  const row = getDb()
    .prepare("SELECT id, email, password_hash FROM account WHERE email = ?")
    .get(email.trim().toLowerCase()) as AccountRow | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) return null;
  return { id: row.id, email: row.email };
}

export type QuestionKind = "short_text" | "long_text" | "single_choice" | "email";

export type FormOption = { id: string; label: string };

export type FormQuestion = {
  id: string;
  prompt: string;
  kind: QuestionKind;
  required: boolean;
  options: FormOption[];
};

export type ThankYouBlock =
  | { id: string; kind: "text"; text: string }
  | { id: string; kind: "mention"; prompt: string; questionId: string }
  | { id: string; kind: "break" };

export type SubmissionAnswer = { questionId: string; prompt: string; value: string };

export type FormSubmission = {
  id: string;
  createdAt: string;
  answers: SubmissionAnswer[];
};

export function readForm(formId: string) {
  const form = getDb().prepare("SELECT id, title FROM form WHERE id = ?").get(formId) as
    | { id: string; title: string }
    | undefined;
  if (!form) return null;

  const rows = getDb()
    .prepare(
      `SELECT q.id, q.prompt, q.kind, q.required, o.id AS option_id, o.label AS option_label
       FROM question q
       LEFT JOIN option o ON o.question_id = q.id
       WHERE q.form_id = ?
       ORDER BY q.position, o.position`,
    )
    .all(formId) as {
    id: string;
    prompt: string;
    kind: QuestionKind;
    required: number;
    option_id: string | null;
    option_label: string | null;
  }[];

  const questions: FormQuestion[] = [];
  for (const row of rows) {
    let question = questions.find((item) => item.id === row.id);
    if (!question) {
      question = {
        id: row.id,
        prompt: row.prompt,
        kind: row.kind,
        required: row.required === 1,
        options: [],
      };
      questions.push(question);
    }
    if (row.option_id && row.option_label !== null)
      question.options.push({ id: row.option_id, label: row.option_label });
  }

  const thankYou = (
    getDb()
      .prepare(
        `SELECT b.id, b.kind, b.text, b.question_id, q.prompt
         FROM thank_you_block b
         LEFT JOIN question q ON q.id = b.question_id
         WHERE b.form_id = ?
         ORDER BY b.position`,
      )
      .all(formId) as {
      id: string;
      kind: "text" | "mention" | "break";
      text: string | null;
      question_id: string | null;
      prompt: string | null;
    }[]
  ).map((block): ThankYouBlock => {
    if (block.kind === "mention")
      return {
        id: block.id,
        kind: "mention",
        prompt: block.prompt ?? "",
        questionId: block.question_id ?? "",
      };
    if (block.kind === "break") return { id: block.id, kind: "break" };
    return { id: block.id, kind: "text", text: block.text ?? "" };
  });

  const submissionRows = getDb()
    .prepare(
      `SELECT s.id, s.created_at, q.id AS question_id, q.prompt, a.value
       FROM submission s
       JOIN answer a ON a.submission_id = s.id
       JOIN question q ON q.id = a.question_id
       WHERE s.form_id = ?
       ORDER BY s.created_at DESC, s.rowid DESC, q.position`,
    )
    .all(formId) as {
    id: string;
    created_at: string;
    question_id: string;
    prompt: string;
    value: string;
  }[];

  const submissions: FormSubmission[] = [];
  for (const row of submissionRows) {
    let submission = submissions.find((item) => item.id === row.id);
    if (!submission) {
      submission = { id: row.id, createdAt: row.created_at, answers: [] };
      submissions.push(submission);
    }
    submission.answers.push({ questionId: row.question_id, prompt: row.prompt, value: row.value });
  }

  return { id: form.id, title: form.title, questions, thankYou, submissions };
}

export type FormSummary = {
  id: string;
  title: string;
  questionCount: number;
  submissionCount: number;
  lastSubmissionAt: string | null;
};

export function listForms(): FormSummary[] {
  return getDb()
    .prepare(
      `SELECT f.id, f.title,
        (SELECT COUNT(*) FROM question q WHERE q.form_id = f.id) AS questionCount,
        (SELECT COUNT(*) FROM submission s WHERE s.form_id = f.id) AS submissionCount,
        (SELECT MAX(s.created_at) FROM submission s WHERE s.form_id = f.id) AS lastSubmissionAt
       FROM form f
       ORDER BY f.title COLLATE NOCASE`,
    )
    .all() as FormSummary[];
}

// A Single choice keeps at least this many Options, while the Account
// edits and when a Respondent submits (spec #1).
export const minOptions = 2;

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

export function createForm(title: string): string | null {
  const trimmed = nonBlank(title);
  if (trimmed === null) return null;
  const id = `form-${crypto.randomUUID()}`;
  getDb().prepare("INSERT INTO form (id, title) VALUES (?, ?)").run(id, trimmed);
  return id;
}

// Deleting a Form removes everything that belongs to it — its Questions
// (and their Options), its Submissions (and their answers), its
// Thank-you page — so its public link stops opening anything.
export function deleteForm(formId: string): boolean {
  const db = getDb();
  if (!formExists(formId)) return false;
  let removed = false;
  withTransaction(() => {
    db.prepare(
      `DELETE FROM answer
       WHERE submission_id IN (SELECT id FROM submission WHERE form_id = ?)
          OR question_id IN (SELECT id FROM question WHERE form_id = ?)`,
    ).run(formId, formId);
    db.prepare("DELETE FROM thank_you_block WHERE form_id = ?").run(formId);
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

export function updateFormTitle(formId: string, title: string): boolean {
  const trimmed = nonBlank(title);
  if (trimmed === null) return false;
  const result = getDb()
    .prepare("UPDATE form SET title = ? WHERE id = ?")
    .run(trimmed, formId);
  return result.changes > 0;
}

export function addQuestion(formId: string, kind: string): string | null {
  if (!(addableKinds as string[]).includes(kind)) return null;
  const questionKind = kind as QuestionKind;
  const db = getDb();
  if (!formExists(formId)) return null;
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
  formId: string,
  questionId: string,
  prompt: string,
): boolean {
  const trimmed = nonBlank(prompt);
  if (trimmed === null) return false;
  const result = getDb()
    .prepare("UPDATE question SET prompt = ? WHERE id = ? AND form_id = ?")
    .run(trimmed, questionId, formId);
  return result.changes > 0;
}

export function setQuestionRequired(
  formId: string,
  questionId: string,
  required: boolean,
): boolean {
  const result = getDb()
    .prepare("UPDATE question SET required = ? WHERE id = ? AND form_id = ?")
    .run(required ? 1 : 0, questionId, formId);
  return result.changes > 0;
}

export function removeQuestion(formId: string, questionId: string): boolean {
  const db = getDb();
  const existing = db
    .prepare("SELECT id FROM question WHERE id = ? AND form_id = ?")
    .get(questionId, formId) as { id: string } | undefined;
  if (!existing) return false;
  withTransaction(() => {
    db.prepare("DELETE FROM answer WHERE question_id = ?").run(questionId);
    db.prepare("DELETE FROM option WHERE question_id = ?").run(questionId);
    db.prepare("DELETE FROM thank_you_block WHERE question_id = ?").run(questionId);
    db.prepare("DELETE FROM question WHERE id = ?").run(questionId);
  });
  return true;
}

export function moveQuestion(
  formId: string,
  questionId: string,
  direction: "earlier" | "later",
): boolean {
  const db = getDb();
  const rows = db
    .prepare("SELECT id, position FROM question WHERE form_id = ? ORDER BY position, rowid")
    .all(formId) as { id: string; position: number }[];
  const index = rows.findIndex((row) => row.id === questionId);
  if (index < 0) return false;
  const otherIndex = direction === "earlier" ? index - 1 : index + 1;
  const current = rows[index];
  const other = rows[otherIndex];
  if (!current || !other) return false;
  withTransaction(() => {
    db.prepare("UPDATE question SET position = ? WHERE id = ?").run(other.position, current.id);
    db.prepare("UPDATE question SET position = ? WHERE id = ?").run(current.position, other.id);
  });
  return true;
}

function isSingleChoiceQuestion(formId: string, questionId: string): boolean {
  const row = getDb()
    .prepare("SELECT kind FROM question WHERE id = ? AND form_id = ?")
    .get(questionId, formId) as { kind: QuestionKind } | undefined;
  return row?.kind === "single_choice";
}

export function addOption(formId: string, questionId: string): string | null {
  if (!isSingleChoiceQuestion(formId, questionId)) return null;
  const db = getDb();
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
  formId: string,
  questionId: string,
  optionId: string,
  label: string,
): boolean {
  const trimmed = nonBlank(label);
  if (trimmed === null || !isSingleChoiceQuestion(formId, questionId)) return false;
  const result = getDb()
    .prepare("UPDATE option SET label = ? WHERE id = ? AND question_id = ?")
    .run(trimmed, optionId, questionId);
  return result.changes > 0;
}

export function removeOption(
  formId: string,
  questionId: string,
  optionId: string,
): boolean {
  if (!isSingleChoiceQuestion(formId, questionId)) return false;
  const db = getDb();
  const count = db
    .prepare("SELECT COUNT(*) AS n FROM option WHERE question_id = ?")
    .get(questionId) as { n: number };
  if (count.n <= minOptions) return false;
  const result = db
    .prepare("DELETE FROM option WHERE id = ? AND question_id = ?")
    .run(optionId, questionId);
  return result.changes > 0;
}

// A Form has no Thank-you page until the Account adds its first block;
// removing every block (or the page) brings the fixed sentence back.
// Text is stored as written, not trimmed: a trailing space before a
// mention is part of the sentence. A mention stores the Question's id,
// so it follows renames and shows that Submission's answer (or blank).
function nextThankYouPosition(formId: string): number {
  const row = getDb()
    .prepare(
      "SELECT COALESCE(MAX(position), 0) + 1 AS position FROM thank_you_block WHERE form_id = ?",
    )
    .get(formId) as { position: number };
  return row.position;
}

function formExists(formId: string): boolean {
  const row = getDb().prepare("SELECT id FROM form WHERE id = ?").get(formId) as
    | { id: string }
    | undefined;
  return row !== undefined;
}

function insertThankYouBlock(
  formId: string,
  kind: "text" | "mention" | "break",
  text: string | null,
  questionId: string | null,
) {
  getDb()
    .prepare(
      "INSERT INTO thank_you_block (id, form_id, position, kind, text, question_id) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(`ty-${crypto.randomUUID()}`, formId, nextThankYouPosition(formId), kind, text, questionId);
}

export function addThankYouText(formId: string, text: string): boolean {
  if (nonBlank(text) === null || !formExists(formId)) return false;
  insertThankYouBlock(formId, "text", text, null);
  return true;
}

export function updateThankYouText(formId: string, blockId: string, text: string): boolean {
  if (nonBlank(text) === null) return false;
  const result = getDb()
    .prepare("UPDATE thank_you_block SET text = ? WHERE id = ? AND form_id = ? AND kind = 'text'")
    .run(text, blockId, formId);
  return result.changes > 0;
}

export function addThankYouMention(formId: string, questionId: string): boolean {
  const question = getDb()
    .prepare("SELECT id FROM question WHERE id = ? AND form_id = ?")
    .get(questionId, formId) as { id: string } | undefined;
  if (!question) return false;
  insertThankYouBlock(formId, "mention", null, questionId);
  return true;
}

export function addThankYouBreak(formId: string): boolean {
  if (!formExists(formId)) return false;
  const count = getDb()
    .prepare("SELECT COUNT(*) AS n FROM thank_you_block WHERE form_id = ?")
    .get(formId) as { n: number };
  if (count.n === 0) return false;
  insertThankYouBlock(formId, "break", null, null);
  return true;
}

export function removeThankYouBlock(formId: string, blockId: string): boolean {
  const db = getDb();
  const result = db
    .prepare("DELETE FROM thank_you_block WHERE id = ? AND form_id = ?")
    .run(blockId, formId);
  if (result.changes === 0) return false;
  // A page left with only line breaks has no words: prune them so the
  // Form goes back to having no Thank-you page (the fixed sentence).
  const content = db
    .prepare(
      "SELECT COUNT(*) AS n FROM thank_you_block WHERE form_id = ? AND kind IN ('text', 'mention')",
    )
    .get(formId) as { n: number };
  if (content.n === 0) {
    db.prepare("DELETE FROM thank_you_block WHERE form_id = ? AND kind = 'break'").run(formId);
  }
  return true;
}

export function removeThankYouPage(formId: string): boolean {
  const result = getDb()
    .prepare("DELETE FROM thank_you_block WHERE form_id = ?")
    .run(formId);
  return result.changes > 0;
}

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
  | { ok: false; refusals: SubmissionRefusal[] };

export type SubmissionDraft = {
  values: Record<string, string>;
  refusals: SubmissionRefusal[];
};

const DRAFT_TTL_MS = 10 * 60 * 1000;

// A refused Submission redirects with only this opaque token. The typed
// answers and refusal reasons wait in the store for one page load, so
// personal answers never appear in browser history, logs or Referer.
export function saveSubmissionDraft(formId: string, draft: SubmissionDraft): string | null {
  if (!formExists(formId)) return null;
  const db = getDb();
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

export function takeSubmissionDraft(formId: string, draftId: string): SubmissionDraft | null {
  if (!/^draft-[0-9a-f-]{36}$/.test(draftId)) return null;
  const db = getDb();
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
    return { values, refusals };
  } catch {
    return null;
  }
}

const refusalReasons: Record<SubmissionRefusalReason, true> = {
  required: true,
  email: true,
  choice: true,
  options: true,
  no_questions: true,
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function submitSubmission(
  formId: string,
  values: Map<string, string[]>,
): SubmissionOutcome | null {
  const form = readForm(formId);
  if (!form) return null;

  if (form.questions.length === 0) {
    return { ok: false, refusals: [{ questionId: "", reason: "no_questions" }] };
  }

  const refusals: SubmissionRefusal[] = [];
  const answers: { questionId: string; value: string }[] = [];

  for (const question of form.questions) {
    const supplied = values.get(question.id) ?? [];
    if (question.kind === "single_choice") {
      const chosen = supplied.filter((value) => value.trim() !== "");
      // The public form sends the Option's id; a label is also accepted
      // so a directly posted label still resolves to that one Option.
      const resolve = (value: string) =>
        question.options.find((option) => option.id === value)?.label ??
        (question.options.some((option) => option.label === value) ? value : null);
      const resolved = chosen.length === 1 ? resolve(chosen[0] ?? "") : null;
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

    const value = (supplied[0] ?? "").trim();
    if (question.required && value === "") {
      refusals.push({ questionId: question.id, reason: "required" });
    } else if (question.kind === "email" && value !== "" && !emailPattern.test(value)) {
      refusals.push({ questionId: question.id, reason: "email" });
    }
    answers.push({ questionId: question.id, value });
  }

  if (refusals.length > 0) return { ok: false, refusals };

  const db = getDb();
  const submissionId = `sub-${crypto.randomUUID()}`;
  withTransaction(() => {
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

function withTransaction(run: () => void) {
  const db = getDb();
  db.exec("BEGIN");
  try {
    run();
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function readSubmission(formId: string, submissionId: string) {
  const form = readForm(formId);
  if (!form) return null;
  const submission = form.submissions.find((item) => item.id === submissionId);
  if (!submission) return null;
  return { form, submission };
}

export function deleteSubmission(formId: string, submissionId: string) {
  const db = getDb();
  const existing = db
    .prepare("SELECT id FROM submission WHERE id = ? AND form_id = ?")
    .get(submissionId, formId) as { id: string } | undefined;
  if (!existing) return;

  withTransaction(() => {
    db.prepare("DELETE FROM answer WHERE submission_id = ?").run(submissionId);
    db.prepare("DELETE FROM submission WHERE id = ?").run(submissionId);
  });
}

export async function currentAccount() {
  const jar = await cookies();
  const accountId = readSession(jar.get("session")?.value);
  if (!accountId) return null;

  const row = getDb()
    .prepare("SELECT id, email FROM account WHERE id = ?")
    .get(accountId) as { id: string; email: string } | undefined;

  return row ?? null;
}
