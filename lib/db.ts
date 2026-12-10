import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { hashPassword } from "./passwords";

const SEED_VERSION = "1";

const dataDir = path.join(process.cwd(), "data");
const dbPath = path.join(dataDir, "service.sqlite");
const versionPath = path.join(dataDir, "seed-version");

const globalForDb = globalThis as unknown as { serviceDb?: DatabaseSync };

export function getDb() {
  if (!globalForDb.serviceDb) {
    globalForDb.serviceDb = openDb();
  }
  return globalForDb.serviceDb;
}

function openDb() {
  mkdirSync(dataDir, { recursive: true });

  let recorded = "";
  try {
    recorded = readFileSync(versionPath, "utf8");
  } catch {
    recorded = "";
  }

  if (recorded !== SEED_VERSION) {
    rmSync(dbPath, { force: true });
    writeFileSync(versionPath, SEED_VERSION);
  }

  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS account (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS form (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS question (
      id TEXT PRIMARY KEY,
      form_id TEXT NOT NULL REFERENCES form(id),
      position INTEGER NOT NULL,
      prompt TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('short_text', 'long_text', 'single_choice', 'email')),
      required INTEGER NOT NULL CHECK (required IN (0, 1))
    );

    CREATE TABLE IF NOT EXISTS option (
      id TEXT PRIMARY KEY,
      question_id TEXT NOT NULL REFERENCES question(id),
      position INTEGER NOT NULL,
      label TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS thank_you_block (
      id TEXT PRIMARY KEY,
      form_id TEXT NOT NULL REFERENCES form(id),
      position INTEGER NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('text', 'mention', 'break')),
      text TEXT,
      question_id TEXT REFERENCES question(id)
    );

    CREATE TABLE IF NOT EXISTS submission (
      id TEXT PRIMARY KEY,
      form_id TEXT NOT NULL REFERENCES form(id),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS answer (
      id TEXT PRIMARY KEY,
      submission_id TEXT NOT NULL REFERENCES submission(id),
      question_id TEXT NOT NULL REFERENCES question(id),
      value TEXT NOT NULL
    );
  `);

  const count = db.prepare("SELECT COUNT(*) AS n FROM account").get() as { n: number };
  if (count.n === 0) seed(db);
  return db;
}

function seed(db: DatabaseSync) {
  const account = db.prepare("INSERT INTO account (id, email, password_hash) VALUES (?, ?, ?)");
  const form = db.prepare("INSERT INTO form (id, title) VALUES (?, ?)");
  const question = db.prepare(
    "INSERT INTO question (id, form_id, position, prompt, kind, required) VALUES (?, ?, ?, ?, ?, ?)",
  );
  const option = db.prepare("INSERT INTO option (id, question_id, position, label) VALUES (?, ?, ?, ?)");
  const block = db.prepare(
    "INSERT INTO thank_you_block (id, form_id, position, kind, text, question_id) VALUES (?, ?, ?, ?, ?, ?)",
  );
  const submission = db.prepare("INSERT INTO submission (id, form_id, created_at) VALUES (?, ?, ?)");
  const answer = db.prepare(
    "INSERT INTO answer (id, submission_id, question_id, value) VALUES (?, ?, ?, ?)",
  );

  db.exec("BEGIN");
  account.run("account-reviewer", "reviewer@tally.test", hashPassword("pearl-review"));
  form.run("contact-us", "Contact us");

  question.run("q-name", "contact-us", 1, "Your name", "short_text", 1);
  question.run("q-message", "contact-us", 2, "Your message", "long_text", 1);
  question.run("q-heard", "contact-us", 3, "How you heard about us", "single_choice", 0);
  question.run("q-email", "contact-us", 4, "Your email", "email", 1);

  option.run("o-friend", "q-heard", 1, "A friend");
  option.run("o-web", "q-heard", 2, "Web search");
  option.run("o-social", "q-heard", 3, "Social media");

  block.run("ty-1", "contact-us", 1, "text", "Thanks for contacting us, ", null);
  block.run("ty-2", "contact-us", 2, "mention", null, "q-name");
  block.run("ty-3", "contact-us", 3, "text", "!", null);
  block.run("ty-4", "contact-us", 4, "break", null, null);
  block.run("ty-5", "contact-us", 5, "text", "We'll be in touch today!", null);

  submission.run("sub-priya", "contact-us", "2026-11-02T09:15:00.000Z");
  answer.run("a-priya-name", "sub-priya", "q-name", "Priya Shah");
  answer.run("a-priya-message", "sub-priya", "q-message", "I found a typo on the pricing section.");
  answer.run("a-priya-heard", "sub-priya", "q-heard", "A friend");
  answer.run("a-priya-email", "sub-priya", "q-email", "priya@example.com");

  submission.run("sub-jonas", "contact-us", "2026-11-20T14:40:00.000Z");
  answer.run("a-jonas-name", "sub-jonas", "q-name", "Jonas Keller");
  answer.run("a-jonas-message", "sub-jonas", "q-message", "Can you call me tomorrow morning?");
  answer.run("a-jonas-heard", "sub-jonas", "q-heard", "Web search");
  answer.run("a-jonas-email", "sub-jonas", "q-email", "jonas@example.com");

  submission.run("sub-samira", "contact-us", "2026-12-01T11:05:00.000Z");
  answer.run("a-samira-name", "sub-samira", "q-name", "Samira Benali");
  answer.run("a-samira-message", "sub-samira", "q-message", "We would like a quote for the spring catalog.");
  answer.run("a-samira-heard", "sub-samira", "q-heard", "Social media");
  answer.run("a-samira-email", "sub-samira", "q-email", "samira@example.com");
  db.exec("COMMIT");
}
