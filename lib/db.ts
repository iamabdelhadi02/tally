import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { hashPassword } from "./passwords.ts";

// Internal store seam: deepened modules receive a Store handle from their
// caller instead of creating one. The production adapter is the file-backed
// SQLite store below; tests use createInMemoryStore(). Nothing about this
// seam appears on any external interface — callers never see a Store.

export type Store = DatabaseSync;

const SEED_VERSION = "1";

const globalForDb = globalThis as unknown as { serviceDb?: Store };

export function getDb(): Store {
  if (!globalForDb.serviceDb) {
    globalForDb.serviceDb = openProductionStore();
  }
  return globalForDb.serviceDb;
}

// Test adapter: a fresh in-memory store with the same schema and seed.
export function createInMemoryStore(): Store {
  return initializeStore(new DatabaseSync(":memory:"));
}

// Production adapter: the demo store lives in data/; the e2e suite points
// TALLY_DATA_DIR at a throwaway directory so a test run can never touch the
// handed-over state. Paths resolve when the store is first opened, not at
// module load.
function openProductionStore(): Store {
  const dataDir = process.env.TALLY_DATA_DIR
    ? path.resolve(process.cwd(), process.env.TALLY_DATA_DIR)
    : path.join(process.cwd(), "data");
  const dbPath = path.join(dataDir, "service.sqlite");
  const versionPath = path.join(dataDir, "seed-version");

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

  return initializeStore(new DatabaseSync(dbPath));
}

function initializeStore(db: DatabaseSync): Store {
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

    -- A refused Submission's typed answers live here for one page load,
    -- never in the URL. Rows are deleted as soon as they are read.
    CREATE TABLE IF NOT EXISTS submission_draft (
      id TEXT PRIMARY KEY,
      form_id TEXT NOT NULL REFERENCES form(id),
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL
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

  const seedEmail = (process.env.SEED_EMAIL ?? "reviewer@tally.test").trim().toLowerCase();
  const seedPassword = process.env.SEED_PASSWORD ?? "pearl-review";

  db.exec("BEGIN");
  account.run("account-reviewer", seedEmail, hashPassword(seedPassword));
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

  submission.run("sub-4c9d7a0e-2f13-4e8a-9b61-0c7d5e33a1f2", "contact-us", "2026-11-02T09:15:00.000Z");
  answer.run("a-2f8e4c1b-9a63-4d71-b5e0-7c1d3a8f6e92", "sub-4c9d7a0e-2f13-4e8a-9b61-0c7d5e33a1f2", "q-name", "Priya Shah");
  answer.run("a-7a3c9e5d-1f24-4b86-a0c9-3d5e8f2b1a64", "sub-4c9d7a0e-2f13-4e8a-9b61-0c7d5e33a1f2", "q-message", "I found a typo on the pricing section.");
  answer.run("a-4d6b1f8a-5c93-4e27-9a74-8b2f0c6d3e15", "sub-4c9d7a0e-2f13-4e8a-9b61-0c7d5e33a1f2", "q-heard", "A friend");
  answer.run("a-8e2f6c3d-7a14-4b59-b1d0-5f9c3a7e2d68", "sub-4c9d7a0e-2f13-4e8a-9b61-0c7d5e33a1f2", "q-email", "priya@example.com");

  submission.run("sub-91a6f2d4-7c3b-4a95-8e06-5d2b1f4c8a73", "contact-us", "2026-11-20T14:40:00.000Z");
  answer.run("a-1c9e7b4a-3d85-4f62-8a1c-6e2d9f3b7c05", "sub-91a6f2d4-7c3b-4a95-8e06-5d2b1f4c8a73", "q-name", "Jonas Keller");
  answer.run("a-5b3d8f1c-6e24-4a79-9c0d-2f7a1e6b3d84", "sub-91a6f2d4-7c3b-4a95-8e06-5d2b1f4c8a73", "q-message", "Can you call me tomorrow morning?");
  answer.run("a-9f4a2c6e-7b31-4d85-a6c9-1e3d8b5f2a07", "sub-91a6f2d4-7c3b-4a95-8e06-5d2b1f4c8a73", "q-heard", "Web search");
  answer.run("a-3e7b5a1d-8c42-4f96-b4d1-7a2c6e9f3b50", "sub-91a6f2d4-7c3b-4a95-8e06-5d2b1f4c8a73", "q-email", "jonas@example.com");

  submission.run("sub-b7e3c5a1-6d24-4f8e-a39c-1e7042b8d6c5", "contact-us", "2026-12-01T11:05:00.000Z");
  answer.run("a-6d1f9b3c-4a75-4e28-8c0d-5b2e7a1f9c36", "sub-b7e3c5a1-6d24-4f8e-a39c-1e7042b8d6c5", "q-name", "Samira Benali");
  answer.run("a-2a8c4e7f-5d13-4b96-a0e2-9c3f6b1d8a47", "sub-b7e3c5a1-6d24-4f8e-a39c-1e7042b8d6c5", "q-message", "We would like a quote for the spring catalog.");
  answer.run("a-7c5e1a9d-3f82-4b64-9d0a-6e2b8f4c1a53", "sub-b7e3c5a1-6d24-4f8e-a39c-1e7042b8d6c5", "q-heard", "Social media");
  answer.run("a-4b9d2f6e-1a37-4c85-b7e0-8f3a5c1d6e92", "sub-b7e3c5a1-6d24-4f8e-a39c-1e7042b8d6c5", "q-email", "samira@example.com");
  db.exec("COMMIT");
}
