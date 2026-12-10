import { execFileSync } from "node:child_process";

/**
 * Tally's issue tracker as the runner sees it: GitHub issues, read with `gh`
 * (docs/agents/issue-tracker.md). A ticket is an issue labelled
 * `ready-for-agent`; it is finished when the issue is closed, and parked when
 * the label is removed (the agent leaves a `needs-info` comment saying why).
 *
 * An issue that other issues name as their `## Parent` is the spec, not a
 * ticket: #1 is the parent of every ticket under it, so it never enters the
 * queue, however it is labelled.
 */

export type Issue = {
  number: number;
  title: string;
  body: string;
  /** Label names, lower-cased. */
  labels: string[];
  /** `open` or `closed`, lower-cased. */
  state: string;
};

export const READY = "ready-for-agent";

/**
 * `Blocked by` as to-tickets writes it: a list under that heading
 * (`- #2 — Sign in…`), or `None (can start immediately)`. Each item counts
 * by the `#N` it names.
 */
export const parseBlockedBy = (body: string): number[] => {
  const lines = body.split("\n");
  const at = lines.findIndex((line) =>
    /^[\s>*_-]*(#+\s*)?blocked[\s-]*by\b/i.test(line),
  );
  if (at === -1) return [];
  const inline = lines[at].replace(/^.*?blocked[\s-]*by[\s*_]*:?[\s*_]*/i, "");
  const items = inline.trim() ? [inline] : listItems(lines.slice(at + 1));
  return items.flatMap((item) => {
    const number = /#(\d+)/.exec(item);
    return number ? [Number(number[1])] : [];
  });
};

/** The list that opens `lines`, blank lines before it skipped. */
const listItems = (lines: string[]): string[] => {
  const items: string[] = [];
  for (const line of lines) {
    const item = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (item) items.push(item[1]);
    else if (line.trim() || items.length) break;
  }
  return items;
};

/** `## Parent\n\n#1`, or a `Part of #1` line. */
export const parseParent = (body: string): number | undefined => {
  const heading = /##\s*Parent\s*\n+\s*(?:Part of\s*)?#(\d+)/i.exec(body);
  if (heading) return Number(heading[1]);
  const partOf = /\bPart of #(\d+)/i.exec(body);
  return partOf ? Number(partOf[1]) : undefined;
};

/** Issues an agent may start now: `ready-for-agent`, not a parent spec, every blocker closed. Lowest number first. */
export const frontier = (issues: Issue[]): Issue[] =>
  issues
    .filter(
      (issue) =>
        issue.state === "open" &&
        issue.labels.includes(READY) &&
        waitingOn(issue, issues).length === 0 &&
        !isParent(issue, issues),
    )
    .sort((a, b) => a.number - b.number);

/** The issue's blockers that are still open. A blocker with no issue behind it counts as finished: `readIssues` lists every state. */
export const waitingOn = (issue: Issue, issues: Issue[]): number[] =>
  parseBlockedBy(issue.body).filter((number) => {
    const blocker = issues.find((candidate) => candidate.number === number);
    return blocker?.state === "open";
  });

/** True when another issue names this one as its parent — it is a spec, not a ticket. */
export const isParent = (issue: Issue, issues: Issue[]): boolean =>
  issues.some(
    (candidate) =>
      candidate.number !== issue.number &&
      parseParent(candidate.body) === issue.number,
  );

/**
 * Every issue, open and closed, any label. Closed tickets must stay visible
 * so their numbers still release dependents and still mark their parent as
 * a spec; a parked ticket (open, label removed) must stay visible so its
 * dependents stay blocked.
 */
export const readIssues = (repoDir: string): Issue[] =>
  ghJson(repoDir, [
    "issue",
    "list",
    "--state",
    "all",
    "--limit",
    "200",
    "--json",
    "number,title,body,labels,state",
  ]).map((raw) => ({
    number: raw.number,
    title: raw.title,
    body: raw.body ?? "",
    labels: (raw.labels ?? []).map((label: { name: string }) =>
      label.name.toLowerCase(),
    ),
    state: raw.state.toLowerCase(),
  }));

/** One issue's state and labels, for the runner's after-a-run check. */
export const issueState = (
  repoDir: string,
  number: number,
): { state: string; labels: string[] } => {
  const raw = ghJson(repoDir, [
    "issue",
    "view",
    String(number),
    "--json",
    "state,labels",
  ]);
  return {
    state: raw.state.toLowerCase(),
    labels: (raw.labels ?? []).map((label: { name: string }) =>
      label.name.toLowerCase(),
    ),
  };
};

const ghJson = (repoDir: string, args: string[]): any =>
  JSON.parse(
    execFileSync("gh", args, {
      cwd: repoDir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 64 * 1024 * 1024,
    }),
  );

export const git = (repoDir: string, ...args: string[]): string =>
  execFileSync("git", args, {
    cwd: repoDir,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
  });
