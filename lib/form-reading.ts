import type { Store } from "./db.ts";
import type { QuestionKind } from "./submission.ts";
import { readThankYouBlocks, type ThankYouBlock } from "./thank-you.ts";

// Form reading, deepened behind one seam: every caller crosses here for
// only the slice it renders instead of assembling the whole Form.
//   readFormHeader      — the {id, title} slice (delete confirm, metadata)
//   readFormQuestions   — ordered Questions with Options (builder, public
//                         page, Submission acceptance)
//   readFormThankYou    — ordered Thank-you blocks (builder, thanks page)
//   readFormSubmissions — all Submissions, newest first (builder)
//   readFormSubmission  — ONE Submission (thanks page)
// readFullForm / readPublicForm / readThankYouSubmission compose those
// slices for their callers. Ordering invariants are preserved exactly:
// Questions by position (Options by position), Thank-you blocks by
// position, Submissions newest first (created_at DESC, rowid DESC) with
// each Submission's answers in Question position order.
//
// DOMAIN PRESERVATION (deliberate, do not "fix" in passing): a
// Submission's answers display the LIVE Question prompt, joined from the
// Question table at read time — there is no prompt-at-submit snapshot.
// Renaming a Question therefore renames the prompt shown above its old
// answers. The same live join supplies a Thank-you mention's prompt.

export type FormOption = { id: string; label: string };

export type FormQuestion = {
  id: string;
  prompt: string;
  kind: QuestionKind;
  required: boolean;
  options: FormOption[];
};

// The Thank-you block type and its reading now live with the rest of
// the Thank-you lifecycle in lib/thank-you.ts; re-exported here so
// form-reading's slice shapes (below) keep their names.
export type { ThankYouBlock } from "./thank-you.ts";

export type SubmissionAnswer = { questionId: string; prompt: string; value: string };

export type FormSubmission = {
  id: string;
  createdAt: string;
  answers: SubmissionAnswer[];
};

export type FormHeader = { id: string; title: string };

// The whole Form, as the builder renders it.
export type FormDetail = FormHeader & {
  questions: FormQuestion[];
  thankYou: ThankYouBlock[];
  submissions: FormSubmission[];
};

// What the public link renders: title and Questions, nothing else.
export type PublicForm = FormHeader & { questions: FormQuestion[] };

// What the Thank-you page renders: the Form's title and Thank-you page
// plus the one Submission that was just sent.
export type ThankYouSubmission = FormHeader & {
  thankYou: ThankYouBlock[];
  submission: FormSubmission;
};

export function readFormHeader(db: Store, formId: string): FormHeader | null {
  const form = db.prepare("SELECT id, title FROM form WHERE id = ?").get(formId) as
    | { id: string; title: string }
    | undefined;
  return form ? { id: form.id, title: form.title } : null;
}

export function readFormQuestions(db: Store, formId: string): FormQuestion[] {
  const rows = db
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
  return questions;
}

// The Thank-you slice is read by the Thank-you module (which owns the
// whole lifecycle); this name is kept for the slice's existing callers.
export const readFormThankYou = readThankYouBlocks;

type SubmissionRow = {
  id: string;
  created_at: string;
  question_id: string;
  prompt: string;
  value: string;
};

// Rows arrive grouped by Submission (newest first) with answers in
// Question position order; fold them into Submissions in that order.
// The prompt is the LIVE Question prompt (q.prompt joined at read time).
function assembleSubmissions(rows: SubmissionRow[]): FormSubmission[] {
  const submissions: FormSubmission[] = [];
  for (const row of rows) {
    let submission = submissions.find((item) => item.id === row.id);
    if (!submission) {
      submission = { id: row.id, createdAt: row.created_at, answers: [] };
      submissions.push(submission);
    }
    submission.answers.push({ questionId: row.question_id, prompt: row.prompt, value: row.value });
  }
  return submissions;
}

export function readFormSubmissions(db: Store, formId: string): FormSubmission[] {
  const rows = db
    .prepare(
      `SELECT s.id, s.created_at, q.id AS question_id, q.prompt, a.value
       FROM submission s
       JOIN answer a ON a.submission_id = s.id
       JOIN question q ON q.id = a.question_id
       WHERE s.form_id = ?
       ORDER BY s.created_at DESC, s.rowid DESC, q.position`,
    )
    .all(formId) as SubmissionRow[];
  return assembleSubmissions(rows);
}

// One Submission of one Form, answers in Question position order, or
// null when the Form or the Submission is not there. As before, a
// Submission with no answers does not surface here.
export function readFormSubmission(
  db: Store,
  formId: string,
  submissionId: string,
): FormSubmission | null {
  const rows = db
    .prepare(
      `SELECT s.id, s.created_at, q.id AS question_id, q.prompt, a.value
       FROM submission s
       JOIN answer a ON a.submission_id = s.id
       JOIN question q ON q.id = a.question_id
       WHERE s.form_id = ? AND s.id = ?
       ORDER BY q.position`,
    )
    .all(formId, submissionId) as SubmissionRow[];
  return assembleSubmissions(rows)[0] ?? null;
}

export function readFullForm(db: Store, formId: string): FormDetail | null {
  const header = readFormHeader(db, formId);
  if (!header) return null;
  return {
    ...header,
    questions: readFormQuestions(db, formId),
    thankYou: readFormThankYou(db, formId),
    submissions: readFormSubmissions(db, formId),
  };
}

export function readPublicForm(db: Store, formId: string): PublicForm | null {
  const header = readFormHeader(db, formId);
  if (!header) return null;
  return { ...header, questions: readFormQuestions(db, formId) };
}

export function readThankYouSubmission(
  db: Store,
  formId: string,
  submissionId: string,
): ThankYouSubmission | null {
  const header = readFormHeader(db, formId);
  if (!header) return null;
  const submission = readFormSubmission(db, formId, submissionId);
  if (!submission) return null;
  return { ...header, thankYou: readFormThankYou(db, formId), submission };
}
