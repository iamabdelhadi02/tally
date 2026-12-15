import type { Store } from "./db.ts";

// The Thank-you page lifecycle, deepened behind one seam: this module
// owns every Thank-you block transition AND the resolution of stored
// blocks to rendered lines for a given mode. Callers receive the store
// handle (see lib/db.ts) for transitions; resolution is pure.
//
// The invariant concentrated here: a Form has no Thank-you page until
// the Account adds its first text or mention block; line breaks alone
// never constitute a page; removing the last content block prunes the
// orphaned breaks and restores the fixed sentence.
//
//   - addThankYouBreak refuses while the Form has no blocks at all, so
//     a break can never be a page's first block.
//   - removeThankYouBlock (and the Question-removal cascade) prune
//     breaks left with no text/mention block beside them.
//   - resolveThankYou treats a block list with no non-break block as
//     the default sentence, however the breaks got there (defense for
//     rows seeded or left by older paths), and splits the rest into
//     lines on breaks — leading, consecutive and trailing breaks each
//     produce their empty line, exactly as the old renderer did.
//
// Text is stored as written, not trimmed: a trailing space before a
// mention is part of the sentence. A mention stores the Question's id,
// so it follows renames (the prompt is the LIVE Question prompt, joined
// at read time) and shows that Submission's answer, or blank, for a
// Respondent. Deleting a Question cascade-deletes its mentions.

export type ThankYouBlock =
  | { id: string; kind: "text"; text: string }
  | { id: string; kind: "mention"; prompt: string; questionId: string }
  | { id: string; kind: "break" };

export const defaultThankYouSentence = "Thanks, your response has been sent.";

// Ordered Thank-you blocks for one Form. A mention whose Question is
// gone (orphan) reads back with an empty prompt and question id — the
// LEFT JOIN fallback preserved from the original reading query.
export function readThankYouBlocks(db: Store, formId: string): ThankYouBlock[] {
  return (
    db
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
        // Live Question prompt at read time.
        prompt: block.prompt ?? "",
        questionId: block.question_id ?? "",
      };
    if (block.kind === "break") return { id: block.id, kind: "break" };
    return { id: block.id, kind: "text", text: block.text ?? "" };
  });
}

// How a Thank-you page is being rendered: the Account's own preview
// shows a mention's (live) Question prompt; a Respondent who just sent
// one Submission sees that Submission's answer in each mention, or a
// blank when the answer was left blank or is absent.
export type ThankYouMode =
  | { kind: "preview" }
  | { kind: "respondent"; answers: ReadonlyMap<string, string> };

export type ThankYouSegment =
  | { kind: "text"; id: string; text: string }
  | { kind: "mention"; id: string; questionId: string; text: string };

export type ThankYouResolution =
  | { kind: "default"; sentence: string }
  | { kind: "custom"; lines: ThankYouSegment[][] };

// Resolve stored blocks to the lines a reader sees. No non-break block
// means no Thank-you page: the fixed sentence. Otherwise breaks split
// lines (each break starts a new line, empty lines included) and every
// mention segment's text is already resolved for the mode.
export function resolveThankYou(
  blocks: readonly ThankYouBlock[],
  mode: ThankYouMode,
): ThankYouResolution {
  if (!blocks.some((block) => block.kind !== "break")) {
    return { kind: "default", sentence: defaultThankYouSentence };
  }

  const lines: ThankYouSegment[][] = [[]];
  for (const block of blocks) {
    if (block.kind === "break") {
      lines.push([]);
    } else if (block.kind === "mention") {
      lines[lines.length - 1]?.push({
        kind: "mention",
        id: block.id,
        questionId: block.questionId,
        text:
          mode.kind === "respondent"
            ? (mode.answers.get(block.questionId) ?? "")
            : block.prompt,
      });
    } else {
      lines[lines.length - 1]?.push({ kind: "text", id: block.id, text: block.text });
    }
  }
  return { kind: "custom", lines };
}

function isBlank(value: string): boolean {
  return value.trim() === "";
}

function formExists(db: Store, formId: string): boolean {
  const row = db.prepare("SELECT id FROM form WHERE id = ?").get(formId) as
    | { id: string }
    | undefined;
  return row !== undefined;
}

function nextThankYouPosition(db: Store, formId: string): number {
  const row = db
    .prepare(
      "SELECT COALESCE(MAX(position), 0) + 1 AS position FROM thank_you_block WHERE form_id = ?",
    )
    .get(formId) as { position: number };
  return row.position;
}

function insertThankYouBlock(
  db: Store,
  formId: string,
  kind: "text" | "mention" | "break",
  text: string | null,
  questionId: string | null,
) {
  db.prepare(
    "INSERT INTO thank_you_block (id, form_id, position, kind, text, question_id) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(`ty-${crypto.randomUUID()}`, formId, nextThankYouPosition(db, formId), kind, text, questionId);
}

// A page left with only line breaks has no words: prune them so the
// Form goes back to having no Thank-you page (the fixed sentence).
function pruneOrphanBreaks(db: Store, formId: string): void {
  const content = db
    .prepare(
      "SELECT COUNT(*) AS n FROM thank_you_block WHERE form_id = ? AND kind IN ('text', 'mention')",
    )
    .get(formId) as { n: number };
  if (content.n === 0) {
    db.prepare("DELETE FROM thank_you_block WHERE form_id = ? AND kind = 'break'").run(formId);
  }
}

// Blank text is refused; accepted text is stored as written, untrimmed.
export function addThankYouText(db: Store, formId: string, text: string): boolean {
  if (isBlank(text) || !formExists(db, formId)) return false;
  insertThankYouBlock(db, formId, "text", text, null);
  return true;
}

export function updateThankYouText(
  db: Store,
  formId: string,
  blockId: string,
  text: string,
): boolean {
  if (isBlank(text)) return false;
  const result = db
    .prepare("UPDATE thank_you_block SET text = ? WHERE id = ? AND form_id = ? AND kind = 'text'")
    .run(text, blockId, formId);
  return result.changes > 0;
}

export function addThankYouMention(db: Store, formId: string, questionId: string): boolean {
  const question = db
    .prepare("SELECT id FROM question WHERE id = ? AND form_id = ?")
    .get(questionId, formId) as { id: string } | undefined;
  if (!question) return false;
  insertThankYouBlock(db, formId, "mention", null, questionId);
  return true;
}

// A break alone never constitutes a page: refused while the Form has
// no Thank-you blocks at all (even if a break-only row somehow exists
// in storage, resolution still treats it as the default sentence).
export function addThankYouBreak(db: Store, formId: string): boolean {
  if (!formExists(db, formId)) return false;
  const count = db
    .prepare("SELECT COUNT(*) AS n FROM thank_you_block WHERE form_id = ?")
    .get(formId) as { n: number };
  if (count.n === 0) return false;
  insertThankYouBlock(db, formId, "break", null, null);
  return true;
}

export function removeThankYouBlock(db: Store, formId: string, blockId: string): boolean {
  const result = db
    .prepare("DELETE FROM thank_you_block WHERE id = ? AND form_id = ?")
    .run(blockId, formId);
  if (result.changes === 0) return false;
  pruneOrphanBreaks(db, formId);
  return true;
}

export function removeThankYouPage(db: Store, formId: string): boolean {
  const result = db.prepare("DELETE FROM thank_you_block WHERE form_id = ?").run(formId);
  return result.changes > 0;
}

// The Question-removal cascade: a mention of the removed Question goes
// with it. If that was the page's last content block, the orphaned
// breaks are pruned too, so the Form returns to the fixed sentence —
// the same invariant removeThankYouBlock maintains.
export function deleteMentionsForQuestion(db: Store, formId: string, questionId: string): void {
  db.prepare("DELETE FROM thank_you_block WHERE question_id = ?").run(questionId);
  pruneOrphanBreaks(db, formId);
}
