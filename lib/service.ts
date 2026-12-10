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

export type FormQuestion = {
  id: string;
  prompt: string;
  kind: QuestionKind;
  required: boolean;
  options: string[];
};

export type ThankYouBlock =
  | { kind: "text"; text: string }
  | { kind: "mention"; prompt: string }
  | { kind: "break" };

export type SubmissionAnswer = { prompt: string; value: string };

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
      `SELECT q.id, q.prompt, q.kind, q.required, o.label AS option_label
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
    if (row.option_label) question.options.push(row.option_label);
  }

  const thankYou = (
    getDb()
      .prepare(
        `SELECT b.kind, b.text, q.prompt
         FROM thank_you_block b
         LEFT JOIN question q ON q.id = b.question_id
         WHERE b.form_id = ?
         ORDER BY b.position`,
      )
      .all(formId) as { kind: "text" | "mention" | "break"; text: string | null; prompt: string | null }[]
  ).map((block): ThankYouBlock => {
    if (block.kind === "mention") return { kind: "mention", prompt: block.prompt ?? "" };
    if (block.kind === "break") return { kind: "break" };
    return { kind: "text", text: block.text ?? "" };
  });

  const submissionRows = getDb()
    .prepare(
      `SELECT s.id, s.created_at, q.prompt, a.value
       FROM submission s
       JOIN answer a ON a.submission_id = s.id
       JOIN question q ON q.id = a.question_id
       WHERE s.form_id = ?
       ORDER BY s.created_at DESC, q.position`,
    )
    .all(formId) as { id: string; created_at: string; prompt: string; value: string }[];

  const submissions: FormSubmission[] = [];
  for (const row of submissionRows) {
    let submission = submissions.find((item) => item.id === row.id);
    if (!submission) {
      submission = { id: row.id, createdAt: row.created_at, answers: [] };
      submissions.push(submission);
    }
    submission.answers.push({ prompt: row.prompt, value: row.value });
  }

  return { id: form.id, title: form.title, questions, thankYou, submissions };
}

export function listForms() {
  return getDb()
    .prepare("SELECT id, title FROM form ORDER BY title COLLATE NOCASE")
    .all() as { id: string; title: string }[];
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
