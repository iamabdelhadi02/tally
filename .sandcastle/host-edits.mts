import { execFileSync } from "node:child_process";

/**
 * The host checkout is where Sandcastle merges a ticket. Uncommitted edits there
 * make `git merge` refuse and the runner abort the rest of the queue. Park them
 * for the merge, then put them back.
 */

const git = (repoDir: string, ...args: string[]): string =>
  execFileSync("git", args, {
    cwd: repoDir,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });

/** True when the checkout has anything a merge could refuse to overwrite. */
export const hostHasEdits = (repoDir: string): boolean =>
  git(repoDir, "status", "--porcelain").trim().length > 0;

/**
 * Stash every tracked and untracked edit. Returns false when there was nothing
 * to park. Ignored files (keys, dependencies) stay where they are.
 */
export const parkHostEdits = (repoDir: string, label: string): boolean => {
  if (!hostHasEdits(repoDir)) return false;
  git(repoDir, "stash", "push", "--include-untracked", "-m", label);
  return true;
};

/**
 * Put the parked edits back. A conflict leaves them in the stash and returns
 * false, so the queue can continue instead of dying on the merge.
 */
export const restoreHostEdits = (repoDir: string): boolean => {
  try {
    git(repoDir, "stash", "pop");
    return true;
  } catch {
    return false;
  }
};
