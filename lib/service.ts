import { cookies } from "next/headers";
import { cache } from "react";
import { getDb, type Store } from "./db";
import {
  readFormHeader as readFormHeaderInStore,
  readFullForm as readFullFormInStore,
  readPublicForm as readPublicFormInStore,
  readThankYouSubmission as readThankYouSubmissionInStore,
} from "./form-reading";
import {
  acceptSubmission as acceptSubmissionInStore,
  minOptions,
  takeSubmissionDraft as takeSubmissionDraftInStore,
  type SubmissionDraft,
  type SubmissionEntries,
  type SubmissionOutcome,
} from "./submission";
import {
  addThankYouBreak as addThankYouBreakInStore,
  addThankYouMention as addThankYouMentionInStore,
  addThankYouText as addThankYouTextInStore,
  removeThankYouBlock as removeThankYouBlockInStore,
  removeThankYouPage as removeThankYouPageInStore,
  updateThankYouText as updateThankYouTextInStore,
} from "./thank-you";
import {
  addOption as addOptionInStore,
  addQuestion as addQuestionInStore,
  createForm as createFormInStore,
  deleteForm as deleteFormInStore,
  deleteSubmission as deleteSubmissionInStore,
  moveQuestion as moveQuestionInStore,
  removeOption as removeOptionInStore,
  removeQuestion as removeQuestionInStore,
  setQuestionRequired as setQuestionRequiredInStore,
  updateFormTitle as updateFormTitleInStore,
  updateOptionLabel as updateOptionLabelInStore,
  updateQuestionPrompt as updateQuestionPromptInStore,
} from "./editing";

export { addableKinds } from "./editing";

export { minOptions };
export {
  defaultThankYouSentence,
  resolveThankYou,
} from "./thank-you";
export type {
  ThankYouBlock,
  ThankYouMode,
  ThankYouResolution,
  ThankYouSegment,
} from "./thank-you";
export type {
  QuestionKind,
  SubmissionDraft,
  SubmissionOutcome,
  SubmissionRefusal,
  SubmissionRefusalReason,
} from "./submission";
import { verifyPassword } from "./passwords";
import { readSession } from "./session";

type AccountRow = { id: string; email: string; password_hash: string };

export function authenticate(email: string, password: string) {
  return authenticateWithStore(getDb(), email, password);
}

function authenticateWithStore(db: Store, email: string, password: string) {
  const row = db
    .prepare("SELECT id, email, password_hash FROM account WHERE email = ?")
    .get(email.trim().toLowerCase()) as AccountRow | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) return null;
  return { id: row.id, email: row.email };
}

// Form reading lives in lib/form-reading.ts behind one seam; these
// store-free facades keep the external interface unchanged and resolve
// the production store here. Each caller crosses the seam for only the
// slice it renders:
//   readForm              — the whole Form (builder page)
//   readFormHeader        — {id, title} only (delete confirm, metadata)
//   readPublicForm        — title + Questions (public page + metadata)
//   readThankYouSubmission — title + Thank-you page + ONE Submission
//                           (thanks page)
// The reading types are re-exported so existing importers keep working.
export type {
  FormDetail,
  FormHeader,
  FormOption,
  FormQuestion,
  FormSubmission,
  PublicForm,
  SubmissionAnswer,
  ThankYouSubmission,
} from "./form-reading";

export function readForm(formId: string) {
  return readFullFormInStore(getDb(), formId);
}

export function readFormHeader(formId: string) {
  return readFormHeaderInStore(getDb(), formId);
}

// Request-memoized: the public page's generateMetadata and the page
// itself both need the title, but they share this one read per request
// instead of reading the Form twice.
export const readPublicForm = cache((formId: string) =>
  readPublicFormInStore(getDb(), formId),
);

export function readThankYouSubmission(formId: string, submissionId: string) {
  return readThankYouSubmissionInStore(getDb(), formId, submissionId);
}

export type FormSummary = {
  id: string;
  title: string;
  questionCount: number;
  submissionCount: number;
  lastSubmissionAt: string | null;
};

export function listForms(): FormSummary[] {
  return listFormsWithStore(getDb());
}

function listFormsWithStore(db: Store): FormSummary[] {
  return db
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

// Editor mutations live in lib/editing.ts behind one seam (Account
// guard -> parse -> apply -> saved/refused outcome; route files call
// its handleEdit adapter directly). These store-free facades keep the
// external interface unchanged and resolve the production store here.
export function createForm(title: string): string | null {
  return createFormInStore(getDb(), title);
}

export function deleteForm(formId: string): boolean {
  return deleteFormInStore(getDb(), formId);
}

export function updateFormTitle(formId: string, title: string): boolean {
  return updateFormTitleInStore(getDb(), formId, title);
}

export function addQuestion(formId: string, kind: string): string | null {
  return addQuestionInStore(getDb(), formId, kind);
}

export function updateQuestionPrompt(
  formId: string,
  questionId: string,
  prompt: string,
): boolean {
  return updateQuestionPromptInStore(getDb(), formId, questionId, prompt);
}

export function setQuestionRequired(
  formId: string,
  questionId: string,
  required: boolean,
): boolean {
  return setQuestionRequiredInStore(getDb(), formId, questionId, required);
}

export function removeQuestion(formId: string, questionId: string): boolean {
  return removeQuestionInStore(getDb(), formId, questionId);
}

export function moveQuestion(
  formId: string,
  questionId: string,
  direction: "earlier" | "later",
): boolean {
  return moveQuestionInStore(getDb(), formId, questionId, direction);
}

export function addOption(formId: string, questionId: string): string | null {
  return addOptionInStore(getDb(), formId, questionId);
}

export function updateOptionLabel(
  formId: string,
  questionId: string,
  optionId: string,
  label: string,
): boolean {
  return updateOptionLabelInStore(getDb(), formId, questionId, optionId, label);
}

export function removeOption(
  formId: string,
  questionId: string,
  optionId: string,
): boolean {
  return removeOptionInStore(getDb(), formId, questionId, optionId);
}

// The Thank-you page lifecycle lives in lib/thank-you.ts (block
// transitions and resolution to lines in both modes); these store-free
// facades keep the external interface unchanged.
export function addThankYouText(formId: string, text: string): boolean {
  return addThankYouTextInStore(getDb(), formId, text);
}

export function updateThankYouText(formId: string, blockId: string, text: string): boolean {
  return updateThankYouTextInStore(getDb(), formId, blockId, text);
}

export function addThankYouMention(formId: string, questionId: string): boolean {
  return addThankYouMentionInStore(getDb(), formId, questionId);
}

export function addThankYouBreak(formId: string): boolean {
  return addThankYouBreakInStore(getDb(), formId);
}

export function removeThankYouBlock(formId: string, blockId: string): boolean {
  return removeThankYouBlockInStore(getDb(), formId, blockId);
}

export function removeThankYouPage(formId: string): boolean {
  return removeThankYouPageInStore(getDb(), formId);
}

// Submission acceptance lives in lib/submission.ts; these facades keep the
// external interface store-free by resolving the production store here.
export function acceptSubmission(
  formId: string,
  entries: SubmissionEntries,
): SubmissionOutcome | null {
  return acceptSubmissionInStore(getDb(), formId, entries);
}

export function takeSubmissionDraft(
  formId: string,
  draftId: string,
): SubmissionDraft | null {
  return takeSubmissionDraftInStore(getDb(), formId, draftId);
}

// Normalized behind lib/editing.ts: deleting a Submission now
// reports whether one was deleted (previously void).
export function deleteSubmission(formId: string, submissionId: string): boolean {
  return deleteSubmissionInStore(getDb(), formId, submissionId);
}

export async function currentAccount() {
  const jar = await cookies();
  const accountId = readSession(jar.get("session")?.value);
  if (!accountId) return null;
  return accountByIdWithStore(getDb(), accountId);
}

function accountByIdWithStore(db: Store, accountId: string) {
  const row = db
    .prepare("SELECT id, email FROM account WHERE id = ?")
    .get(accountId) as { id: string; email: string } | undefined;

  return row ?? null;
}
