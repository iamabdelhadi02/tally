import assert from "node:assert/strict";
import { test } from "node:test";
import { createInMemoryStore } from "./db.ts";
import {
  addThankYouBreak,
  addThankYouMention,
  addThankYouText,
  defaultThankYouSentence,
  deleteMentionsForQuestion,
  readThankYouBlocks,
  removeThankYouBlock,
  removeThankYouPage,
  resolveThankYou,
  updateThankYouText,
  type ThankYouBlock,
} from "./thank-you.ts";

// Fast in-process tests through the deepened Thank-you interface, using
// the internal in-memory store adapter. Each test gets a fresh seeded
// store ("Contact us": q-name, q-message, q-heard, q-email; a Thank-you
// page: text "Thanks for contacting us, ", mention q-name, text "!",
// break, text "We'll be in touch today!").

const text = (id: string, value: string): ThankYouBlock => ({ id, kind: "text", text: value });
const mention = (id: string, prompt: string, questionId: string): ThankYouBlock => ({
  id,
  kind: "mention",
  prompt,
  questionId,
});
const brk = (id: string): ThankYouBlock => ({ id, kind: "break" });

function freshForm(db: ReturnType<typeof createInMemoryStore>, id: string) {
  db.prepare("INSERT INTO form (id, title) VALUES (?, ?)").run(id, id);
  db.prepare(
    "INSERT INTO question (id, form_id, position, prompt, kind, required) VALUES (?, ?, 1, 'Nickname', 'short_text', 0)",
  ).run(`q-${id}`, id);
  return `q-${id}`;
}

test("seed blocks read back unchanged and resolve in both modes", () => {
  const db = createInMemoryStore();
  const blocks = readThankYouBlocks(db, "contact-us");
  assert.deepEqual(blocks, [
    { id: "ty-1", kind: "text", text: "Thanks for contacting us, " },
    { id: "ty-2", kind: "mention", prompt: "Your name", questionId: "q-name" },
    { id: "ty-3", kind: "text", text: "!" },
    { id: "ty-4", kind: "break" },
    { id: "ty-5", kind: "text", text: "We'll be in touch today!" },
  ]);

  // Preview (the Account's view): the mention shows the live prompt.
  assert.deepEqual(resolveThankYou(blocks, { kind: "preview" }), {
    kind: "custom",
    lines: [
      [
        { kind: "text", id: "ty-1", text: "Thanks for contacting us, " },
        { kind: "mention", id: "ty-2", questionId: "q-name", text: "Your name" },
        { kind: "text", id: "ty-3", text: "!" },
      ],
      [{ kind: "text", id: "ty-5", text: "We'll be in touch today!" }],
    ],
  });

  // Respondent: the mention shows that Submission's answer.
  const answers = new Map([["q-name", "Priya Shah"]]);
  const resolved = resolveThankYou(blocks, { kind: "respondent", answers });
  assert.equal(resolved.kind, "custom");
  assert.equal(resolved.kind === "custom" ? resolved.lines[0]?.[1]?.text : null, "Priya Shah");
});

test("break-only page resolves to the fixed sentence in both modes", () => {
  const blocks = [brk("b1"), brk("b2")];
  for (const mode of [
    { kind: "preview" } as const,
    { kind: "respondent", answers: new Map([["q-name", "Ada"]]) } as const,
  ]) {
    assert.deepEqual(resolveThankYou(blocks, mode), {
      kind: "default",
      sentence: defaultThankYouSentence,
    });
  }
  assert.equal(defaultThankYouSentence, "Thanks, your response has been sent.");
  // An empty block list is likewise no page.
  assert.deepEqual(resolveThankYou([], { kind: "preview" }), {
    kind: "default",
    sentence: defaultThankYouSentence,
  });
});

test("addThankYouBreak is refused at zero blocks and cannot start a page", () => {
  const db = createInMemoryStore();
  const formId = "break-first";
  freshForm(db, formId);

  assert.equal(addThankYouBreak(db, formId), false);
  assert.deepEqual(readThankYouBlocks(db, formId), []);
  assert.deepEqual(resolveThankYou(readThankYouBlocks(db, formId), { kind: "preview" }), {
    kind: "default",
    sentence: defaultThankYouSentence,
  });

  // A missing Form refuses too, as does a break after removing the page.
  assert.equal(addThankYouBreak(db, "no-such-form"), false);
  assert.equal(addThankYouText(db, formId, "Words"), true);
  assert.equal(addThankYouBreak(db, formId), true);
  assert.equal(removeThankYouPage(db, formId), true);
  assert.equal(addThankYouBreak(db, formId), false);
  assert.deepEqual(readThankYouBlocks(db, formId), []);
});

test("leading, consecutive and trailing breaks each produce an empty line", () => {
  const blocks = [brk("b1"), text("t1", "First"), brk("b2"), brk("b3"), text("t2", "Second"), brk("b4")];
  assert.deepEqual(resolveThankYou(blocks, { kind: "preview" }), {
    kind: "custom",
    lines: [
      [],
      [{ kind: "text", id: "t1", text: "First" }],
      [],
      [{ kind: "text", id: "t2", text: "Second" }],
      [],
    ],
  });
});

test("mention-only page is a page: preview shows prompt, respondent answer or blank", () => {
  const blocks = [mention("m1", "Your name", "q-name")];

  assert.deepEqual(resolveThankYou(blocks, { kind: "preview" }), {
    kind: "custom",
    lines: [[{ kind: "mention", id: "m1", questionId: "q-name", text: "Your name" }]],
  });

  const answered = resolveThankYou(blocks, {
    kind: "respondent",
    answers: new Map([["q-name", "Ada Lovelace"]]),
  });
  assert.equal(answered.kind === "custom" ? answered.lines[0]?.[0]?.text : null, "Ada Lovelace");

  // Left blank, and absent from the answers alike, render blank.
  for (const answers of [new Map([["q-name", ""]]), new Map<string, string>()]) {
    const blank = resolveThankYou(blocks, { kind: "respondent", answers });
    assert.deepEqual(blank, {
      kind: "custom",
      lines: [[{ kind: "mention", id: "m1", questionId: "q-name", text: "" }]],
    });
  }
});

test("orphan mention falls back to blank in both modes", () => {
  const db = createInMemoryStore();
  const formId = "orphan-form";
  freshForm(db, formId);
  assert.equal(addThankYouText(db, formId, "Hello "), true);
  assert.equal(addThankYouMention(db, formId, "q-orphan-form"), true);

  // Orphan the mention the way a stale row would: no Question behind it.
  db.prepare("UPDATE thank_you_block SET question_id = NULL WHERE form_id = ? AND kind = 'mention'").run(
    formId,
  );
  const blocks = readThankYouBlocks(db, formId);
  const orphan = blocks.find((block) => block.kind === "mention");
  assert.deepEqual(orphan, { id: orphan?.id, kind: "mention", prompt: "", questionId: "" });

  for (const mode of [
    { kind: "preview" } as const,
    { kind: "respondent", answers: new Map<string, string>() } as const,
  ]) {
    const resolved = resolveThankYou(blocks, mode);
    assert.equal(resolved.kind, "custom");
    assert.equal(resolved.kind === "custom" ? resolved.lines[0]?.[1]?.text : null, "");
  }
});

test("removing the last text block prunes breaks and restores the fixed sentence", () => {
  const db = createInMemoryStore();
  const formId = "prune-form";
  freshForm(db, formId);

  assert.equal(addThankYouText(db, formId, "Only words"), true);
  assert.equal(addThankYouBreak(db, formId), true);
  assert.equal(addThankYouText(db, formId, "Second line"), true);
  assert.equal(readThankYouBlocks(db, formId).length, 3);

  const textIds = readThankYouBlocks(db, formId)
    .filter((block) => block.kind === "text")
    .map((block) => block.id);
  assert.equal(removeThankYouBlock(db, formId, textIds[0] ?? ""), true);
  // One text block remains, so the break survives.
  assert.deepEqual(
    readThankYouBlocks(db, formId).map((block) => block.kind),
    ["break", "text"],
  );

  assert.equal(removeThankYouBlock(db, formId, textIds[1] ?? ""), true);
  // No words left: the orphaned break is pruned, back to no page.
  assert.deepEqual(readThankYouBlocks(db, formId), []);
  assert.deepEqual(resolveThankYou(readThankYouBlocks(db, formId), { kind: "preview" }), {
    kind: "default",
    sentence: defaultThankYouSentence,
  });

  // Removing a block that is not there refuses and changes nothing.
  assert.equal(removeThankYouBlock(db, formId, "ty-nope"), false);
});

test("text is stored untrimmed (trailing space before a mention matters), blank refused", () => {
  const db = createInMemoryStore();
  const formId = "untrimmed-form";
  const questionId = freshForm(db, formId);

  assert.equal(addThankYouText(db, formId, "Hello "), true);
  assert.equal(addThankYouMention(db, formId, questionId), true);
  const blocks = readThankYouBlocks(db, formId);
  assert.deepEqual(blocks[0], { id: blocks[0]?.id, kind: "text", text: "Hello " });

  const textId = blocks[0]?.id ?? "";
  assert.equal(updateThankYouText(db, formId, textId, "Hi  "), true);
  assert.equal(
    readThankYouBlocks(db, formId).find((block) => block.id === textId)?.kind === "text"
      ? (readThankYouBlocks(db, formId).find((b) => b.id === textId) as { text: string }).text
      : null,
    "Hi  ",
  );

  // Blank add/update are refused and leave the page as it was.
  assert.equal(addThankYouText(db, formId, "   "), false);
  assert.equal(updateThankYouText(db, formId, textId, "  "), false);
  assert.equal(readThankYouBlocks(db, formId).length, 2);
  assert.equal(addThankYouText(db, "no-such-form", "Words"), false);
});

test("a mention follows its Question's rename in preview, the answer for a Respondent", () => {
  const db = createInMemoryStore();
  const formId = "rename-form";
  const questionId = freshForm(db, formId);
  assert.equal(addThankYouText(db, formId, "Hello "), true);
  assert.equal(addThankYouMention(db, formId, questionId), true);

  db.prepare("UPDATE question SET prompt = 'Your nickname' WHERE id = ?").run(questionId);

  const blocks = readThankYouBlocks(db, formId);
  const preview = resolveThankYou(blocks, { kind: "preview" });
  assert.equal(preview.kind === "custom" ? preview.lines[0]?.[1]?.text : null, "Your nickname");

  const respondent = resolveThankYou(blocks, {
    kind: "respondent",
    answers: new Map([[questionId, "Ada"]]),
  });
  assert.equal(respondent.kind === "custom" ? respondent.lines[0]?.[1]?.text : null, "Ada");
});

test("addThankYouMention refuses a Question of another Form or a missing one", () => {
  const db = createInMemoryStore();
  const formId = "mention-form";
  freshForm(db, formId);

  // q-name belongs to the seeded "Contact us" Form, not this one.
  assert.equal(addThankYouMention(db, formId, "q-name"), false);
  assert.equal(addThankYouMention(db, formId, "q-nope"), false);
  assert.deepEqual(readThankYouBlocks(db, formId), []);
});

test("deleting a Question cascade-deletes its mentions (and prunes orphan breaks)", () => {
  const db = createInMemoryStore();

  // Seeded page: deleting q-name's mentions leaves the text and break.
  deleteMentionsForQuestion(db, "contact-us", "q-name");
  assert.deepEqual(
    readThankYouBlocks(db, "contact-us").map((block) => block.kind),
    ["text", "text", "break", "text"],
  );

  // Mention-only page with a trailing break: the cascade removes the
  // mention and prunes the now-orphaned break, restoring no page.
  const formId = "cascade-form";
  const questionId = freshForm(db, formId);
  assert.equal(addThankYouMention(db, formId, questionId), true);
  assert.equal(addThankYouBreak(db, formId), true);
  deleteMentionsForQuestion(db, formId, questionId);
  assert.deepEqual(readThankYouBlocks(db, formId), []);
  assert.deepEqual(resolveThankYou(readThankYouBlocks(db, formId), { kind: "preview" }), {
    kind: "default",
    sentence: defaultThankYouSentence,
  });
});

test("removeThankYouPage clears every block once, then refuses", () => {
  const db = createInMemoryStore();
  assert.equal(removeThankYouPage(db, "contact-us"), true);
  assert.deepEqual(readThankYouBlocks(db, "contact-us"), []);
  assert.equal(removeThankYouPage(db, "contact-us"), false);
});
