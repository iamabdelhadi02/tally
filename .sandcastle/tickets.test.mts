import assert from "node:assert/strict";
import { test } from "node:test";
import {
  frontier,
  isParent,
  parseBlockedBy,
  parseParent,
  waitingOn,
  type Issue,
} from "./tickets.mts";

const issue = (
  number: number,
  body: string,
  overrides: Partial<Issue> = {},
): Issue => ({
  number,
  title: `Issue ${number}`,
  body,
  labels: ["ready-for-agent"],
  state: "open",
  ...overrides,
});

/** Tally's real queue shape: #1 the parent spec, #2 free, the rest blocked as written on GitHub. */
const tallyQueue = (): Issue[] => [
  issue(1, "## Problem Statement\n\nThe spec."),
  issue(
    2,
    "## Parent\n\n#1\n\n## Blocked by\n\n- None (can start immediately)\n",
  ),
  issue(3, "## Parent\n\n#1\n\n## Blocked by\n\n- #2 — Sign in\n"),
  issue(4, "## Parent\n\n#1\n\n## Blocked by\n\n- #3 — Respondent submits\n"),
  issue(5, "## Parent\n\n#1\n\n## Blocked by\n\n- #4 — Create a Form\n"),
  issue(
    6,
    "## Parent\n\n#1\n\n## Blocked by\n\n- #3 — Respondent submits\n- #4 — Create a Form\n",
  ),
  issue(7, "## Parent\n\n#1\n\n## Blocked by\n\n- #3 — Respondent submits\n"),
];

test("Blocked by parses the list under the heading, and None as empty", () => {
  assert.deepEqual(
    parseBlockedBy("## Blocked by\n\n- #3 — Respondent submits\n- #4 — Create\n\n## What to build\n"),
    [3, 4],
  );
  assert.deepEqual(
    parseBlockedBy("## Blocked by\n\n- None (can start immediately)\n"),
    [],
  );
  assert.deepEqual(parseBlockedBy("No blockers section at all."), []);
});

test("Parent parses the heading form and the Part of form", () => {
  assert.equal(parseParent("## Parent\n\n#1\n\n## What to build\n"), 1);
  assert.equal(parseParent("Part of #1 at the top."), 1);
  assert.equal(parseParent("The spec itself, with no parent."), undefined);
});

test("the frontier is the free ticket, never the parent spec", () => {
  const queue = tallyQueue();
  assert.deepEqual(
    frontier(queue).map((ticket) => ticket.number),
    [2],
  );
  assert.equal(isParent(queue[0], queue), true);
  assert.equal(isParent(queue[1], queue), false);
});

test("closing a blocker releases its dependents, lowest number first", () => {
  const after2 = tallyQueue().map((ticket) =>
    ticket.number === 2 ? { ...ticket, state: "closed" } : ticket,
  );
  assert.deepEqual(
    frontier(after2).map((ticket) => ticket.number),
    [3],
  );

  const after3 = after2.map((ticket) =>
    ticket.number === 3 ? { ...ticket, state: "closed" } : ticket,
  );
  assert.deepEqual(
    frontier(after3).map((ticket) => ticket.number),
    [4, 7],
  );
  assert.deepEqual(waitingOn(after3[5], after3), [4]);
});

test("a parked ticket (open, label removed) keeps its dependents blocked", () => {
  const parked = tallyQueue().map((ticket) =>
    ticket.number === 2
      ? { ...ticket, state: "closed" }
      : ticket.number === 3
        ? { ...ticket, labels: ["needs-info"] }
        : ticket,
  );
  assert.deepEqual(waitingOn(parked[3], parked), [3]);
  assert.deepEqual(frontier(parked), []);
});

test("the parent spec stays out of the queue even after its tickets close", () => {
  const allClosed = tallyQueue().map((ticket) =>
    ticket.number === 1 ? ticket : { ...ticket, state: "closed" },
  );
  assert.deepEqual(frontier(allClosed), []);
});
