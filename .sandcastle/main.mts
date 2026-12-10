import { existsSync, mkdirSync, statfsSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { homedir, tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { run } from "@ai-hero/sandcastle";
import { noSandbox } from "@ai-hero/sandcastle/sandboxes/no-sandbox";
import { parkHostEdits, restoreHostEdits } from "./host-edits.mts";
import { modelSpecFor, subAgents, type Role } from "./models.mts";
import { opencode } from "./opencode.mts";
import {
  frontier,
  git,
  issueState,
  parseParent,
  readIssues,
  waitingOn,
  READY,
  type Issue,
} from "./tickets.mts";

/**
 * Works Tally's GitHub issue queue with AFK agents, one ticket at a time, on
 * this Mac, with no container. Every role runs on Muse Ember 1.1 Free: the
 * implementer and the browser walker at `medium` effort, the two reviewers
 * and the merger at `max` (models.mts). See README.md beside this file.
 *
 *   npm --prefix .sandcastle run sandcastle -- --list      the queue, and what each ticket waits on
 *   npm --prefix .sandcastle run sandcastle                every ready ticket, until none is left
 *   npm --prefix .sandcastle run sandcastle -- --issue 2   just this ticket
 *   npm --prefix .sandcastle run sandcastle -- --max 1    just the next ticket
 *   npm --prefix .sandcastle run sandcastle -- --model <name>   every role on one model
 *   npm --prefix .sandcastle run sandcastle -- --effort high    every role at that effort
 */

/** Agent sessions one ticket may use: a ticket can outlast one context window. */
const SESSIONS_PER_TICKET = 3;

const GIB = 1024 ** 3;

/**
 * Free disk space a ticket needs before it starts: its worktree and the
 * app's node_modules copied in take a few GiB at most (APFS clone, mostly),
 * and a full disk stalls the machine and the queue.
 */
const NEEDED_DISK = 3 * GIB;

/** What the volume holding the repo has left. */
const freeDisk = (dir: string) => {
  const { bavail, bsize } = statfsSync(dir);
  return bavail * bsize;
};

const repoDir = fileURLToPath(new URL("..", import.meta.url));

const { values: flags } = parseArgs({
  allowPositionals: false,
  options: {
    list: { type: "boolean" },
    max: { type: "string" },
    model: { type: "string" },
    effort: { type: "string" },
    issue: { type: "string" },
  },
});

/**
 * `--model` / `--effort` set the all-roles environment names models.mts
 * reads, so a flag moves every role at once and a per-role
 * `SANDCASTLE_MODEL_<ROLE>` still wins over it.
 */
if (flags.model) process.env.SANDCASTLE_MODEL = flags.model;
const EFFORTS: readonly string[] = ["low", "medium", "high", "xhigh", "max"];
if (flags.effort !== undefined && !EFFORTS.includes(flags.effort)) {
  console.error("--effort takes low, medium, high, xhigh or max.");
  process.exit(1);
}
if (flags.effort) process.env.SANDCASTLE_EFFORT = flags.effort;

/** Every role's model spec, for the startup banner and prompt.md's sub-agents. */
const ROLES: Role[] = ["implementer", "reviewer", "merger", "walker"];
const SUB_AGENTS = subAgents();

const max = flags.max === undefined ? Infinity : Number(flags.max);
if (!(max === Infinity || (Number.isInteger(max) && max >= 1))) {
  console.error("--max takes a whole number of tickets, 1 or more.");
  process.exit(1);
}
const onlyIssue =
  flags.issue === undefined ? undefined : Number(flags.issue);
if (onlyIssue !== undefined && !(Number.isInteger(onlyIssue) && onlyIssue >= 1)) {
  console.error("--issue takes a whole issue number, 1 or more.");
  process.exit(1);
}

try {
  git(repoDir, "rev-parse", "--verify", "HEAD");
} catch {
  console.error(
    "The repo has no commits yet. Agents work from commits: commit the repo first.",
  );
  process.exit(1);
}

try {
  execFileSync("gh", ["auth", "status"], {
    cwd: repoDir,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
} catch {
  console.error(
    "Not signed in to GitHub (`gh auth status` failed). The queue is GitHub issues: run `gh auth login` first.",
  );
  process.exit(1);
}

const issues = () => readIssues(repoDir);
const queue = (all: Issue[]) => frontier(all);

function printBoard(all: Issue[]) {
  const ready = queue(all);
  for (const role of ROLES)
    console.log(`${role.padEnd(12)}${modelSpecFor(role)}`);
  console.log("");
  for (const issue of [...all].sort((a, b) => a.number - b.number)) {
    if (issue.state !== "open") continue;
    const place = ready.indexOf(issue);
    const waits = waitingOn(issue, all);
    const note =
      place >= 0
        ? `  <- queue #${place + 1}`
        : waits.length
          ? `  (waits on ${waits.map((n) => `#${n}`).join(", ")})`
          : issue.labels.includes(READY)
            ? "  (a parent spec, not a ticket)"
            : "";
    console.log(
      `#${issue.number}  ${issue.labels.includes(READY) ? READY : "parked"}  ${issue.title}${note}`,
    );
  }
  if (ready.length === 0)
    console.log("\nNothing is ready for an agent.");
}

if (flags.list) {
  printBoard(issues());
  process.exit(0);
}

/**
 * Every run() starts with `git config --global` writes: safe.directory for the
 * worktree, then user.name and user.email. With noSandbox() the "sandbox" is this
 * Mac, so they would land in ~/.gitconfig, one more safe.directory line per run,
 * forever. GIT_CONFIG_GLOBAL points them at a file of the runner's own, rewritten
 * at each launch. It includes your real global config, so the agent still commits
 * as you and uses your credential helper.
 */
const privateGitConfig = () => {
  const dir = join(tmpdir(), "sandcastle-tally");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "gitconfig");
  const xdg = process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
  const globals = process.env.GIT_CONFIG_GLOBAL
    ? [process.env.GIT_CONFIG_GLOBAL]
    : [join(xdg, "git", "config"), join(homedir(), ".gitconfig")];
  // Quoted: unquoted, a ; or # in a path starts a comment and git silently reads a truncated path.
  const includes = globals.map(
    (path) => `\tpath = "${path.replace(/[\\"]/g, "\\$&")}"`,
  );
  writeFileSync(file, ["[include]", ...includes, ""].join("\n"));
  return file;
};

/**
 * A worktree is a fresh checkout, so it has no node_modules. Each app's is
 * copied in before the agent starts: every committed package.json directory
 * (except this .sandcastle tooling's own) whose node_modules the host
 * checkout has. On macOS sandcastle copies with `cp -c`, an APFS clone:
 * seconds, and no extra disk. With no app committed yet, there is nothing
 * to copy and the agent installs its own.
 */
const dependencyDirs = () =>
  git(repoDir, "ls-tree", "-r", "-z", "--name-only", "HEAD")
    .split("\0")
    .filter(
      (path) =>
        path.endsWith("/package.json") && !path.includes("node_modules/"),
    )
    .map((path) => dirname(path))
    .filter((dir) => dir !== ".sandcastle" && existsSync(join(repoDir, dir, "node_modules")))
    .map((dir) => join(dir, "node_modules"));

const abort = new AbortController();
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => abort.abort(new Error(`Stopped by ${signal}.`)));
}

const gitConfig = privateGitConfig();
const worked: string[] = [];

try {
  while (worked.length < max) {
    const all = issues();
    const ready = queue(all);
    const ticket =
      onlyIssue === undefined
        ? ready[0]
        : ready.find((issue) => issue.number === onlyIssue);
    if (!ticket) {
      if (onlyIssue !== undefined && worked.length === 0) {
        const wanted = all.find((issue) => issue.number === onlyIssue);
        console.error(
          wanted
            ? `#${onlyIssue} is not ready: ${waitingOn(wanted, all).length ? `waits on ${waitingOn(wanted, all).map((n) => `#${n}`).join(", ")}` : wanted.state !== "open" ? "closed" : "not labelled ready-for-agent"}. Frontier: ${ready.map((issue) => `#${issue.number}`).join(", ") || "nothing"}.`
            : `There is no issue #${onlyIssue}.`,
        );
        process.exitCode = 1;
      }
      break;
    }

    const free = freeDisk(repoDir);
    if (free < NEEDED_DISK) {
      console.log(
        `\nStopping: ${(free / GIB).toFixed(1)} GiB free, under the ${NEEDED_DISK / GIB} GiB a ticket needs.` +
          "\nFree some disk, then run the queue again. No worktree was made.",
      );
      process.exitCode = 1;
      break;
    }

    const dependencies = dependencyDirs();
    const parent = parseParent(ticket.body);
    console.log(
      `\n== #${ticket.number}: ${ticket.title}\n   ${modelSpecFor("implementer")} (implementer); reviewers ${modelSpecFor("reviewer")}, merger ${modelSpecFor("merger")}, walker ${modelSpecFor("walker")}` +
        (dependencies.length
          ? `; copies ${dependencies.join(", ")}`
          : "; no committed node_modules to copy") +
        "\n",
    );
    const parked = parkHostEdits(
      repoDir,
      `sandcastle: tally #${ticket.number}`,
    );
    if (parked) {
      console.log(
        "   parked uncommitted edits so the merge can land; they come back after this ticket",
      );
    }
    let result;
    try {
      result = await run({
        name: `issue-${ticket.number}`,
        cwd: repoDir,
        agent: opencode(modelSpecFor("implementer")),
        sandbox: noSandbox({ env: { GIT_CONFIG_GLOBAL: gitConfig } }),
        // Its own worktree and temp branch, merged into your current branch when the
        // run ends: the agent never works in the checkout you are editing.
        branchStrategy: { type: "merge-to-head" },
        copyToWorktree: dependencies,
        // Far above the measured copy time: a loaded machine makes the copy
        // many times slower. The git steps default to 10-30 s, which a load
        // average of 200 overran (qatrah, 2026-09-24).
        timeouts: {
          copyToWorktreeMs: 600_000,
          gitSetupMs: 120_000,
          commitCollectionMs: 300_000,
          mergeToHostMs: 300_000,
        },
        promptFile: join(repoDir, ".sandcastle/prompt.md"),
        promptArgs: {
          ISSUE_NUMBER: String(ticket.number),
          ISSUE_TITLE: ticket.title,
          PARENT: parent === undefined ? "none" : `#${parent}`,
          ...SUB_AGENTS,
        },
        maxIterations: SESSIONS_PER_TICKET,
        // The timer resets on each line the agent prints, and a long verify chain
        // prints nothing between its stages: 40 minutes leaves room for the full one.
        idleTimeoutSeconds: 2400,
        signal: abort.signal,
      });
    } finally {
      if (parked && !restoreHostEdits(repoDir)) {
        console.error(
          "   your uncommitted edits overlap the merge and were left in the stash (git stash list)",
        );
      }
    }

    const after = issueState(repoDir, ticket.number);
    const stillReady =
      after.state === "open" && after.labels.includes(READY);
    const outcome =
      after.state === "closed"
        ? "done"
        : stillReady
          ? "still ready-for-agent"
          : "parked";
    worked.push(`#${ticket.number}: ${outcome}`);
    console.log(
      `\n   ${outcome}, ${result.commits.length} commit(s) merged into ${result.branch}`,
    );
    if (result.logFilePath)
      console.log(`   log: ${relative(repoDir, result.logFilePath)}`);
    if (result.preservedWorktreePath)
      console.log(
        `   left uncommitted files in ${result.preservedWorktreePath}`,
      );

    if (stillReady) {
      console.log(
        `\nStopping: after ${SESSIONS_PER_TICKET} sessions #${ticket.number} is still ready-for-agent.` +
          "\nRead its log before running it again.",
      );
      process.exitCode = 1;
      break;
    }
    if (onlyIssue !== undefined) break;
  }
} catch (error) {
  if (!abort.signal.aborted) throw error;
  console.error(
    `\n${abort.signal.reason.message} The agent's worktree stays under .sandcastle/worktrees/.`,
  );
  process.exitCode = 130;
}

console.log(
  worked.length
    ? `\nWorked ${worked.length} ticket(s):\n  ${worked.join("\n  ")}`
    : "\nNothing is ready for an agent.",
);
