# Sandcastle: AFK agents for Tally

`npm --prefix .sandcastle run sandcastle` hands Tally's tickets to AFK OpenCode agents, one ticket at a time, on this Mac. There is no container: each agent is an ordinary `opencode` process working in its own git worktree, and its commits are merged into your current branch when its ticket ends. Nothing is pushed: `git push` when you want GitHub to have it.

```bash
npm --prefix .sandcastle install          # once (runner tooling lives in .sandcastle/)
npm --prefix .sandcastle run sandcastle -- --list       # the queue, the model table, and what each ticket waits on
npm --prefix .sandcastle run sandcastle                   # work the queue until nothing is ready
npm --prefix .sandcastle run sandcastle -- --issue 2      # just this ticket (must be on the frontier)
npm --prefix .sandcastle run sandcastle -- --max 1        # just the next ticket
npm --prefix .sandcastle run sandcastle -- --model opencode-go/muse-ember-1.1-free#max   # explicit override
npm --prefix .sandcastle run sandcastle -- --effort high  # every role at that effort
npm --prefix .sandcastle run sandcastle:test              # the model-table and queue tests
```

Run one session at a time: two would pick the same ticket.

## The queue

Tickets are GitHub issues (docs/agents/issue-tracker.md), read with `gh`. A ticket is queued when its issue is open and labelled `ready-for-agent`, and every issue named under its `## Blocked by` is closed. Lowest number first. An issue other issues name as their `## Parent` is the spec (#1), not a ticket, and never enters the queue. A ticket that needs a human loses the `ready-for-agent` label (parked, with a `needs-info` comment), drops out of the queue, and keeps its dependents blocked until it is closed.

The queue works from GitHub, not from HEAD, and `gh` must be signed in (`gh auth login`). Each ticket ends one of three ways, which the runner reads back from GitHub after the run:

- **done**: the issue is closed. The agent built the ticket, ran the app's checks, walked the browser where the criteria needed eyes, reviewed its diff with `code-review`, and closed the issue with a summary comment. Its commits are merged into your branch and the next ticket starts.
- **parked**: the issue is open without the `ready-for-agent` label and carries a comment saying what is needed from you. The next ticket starts.
- **unfinished** after 3 agent sessions: the issue is still `ready-for-agent`. The runner stops, so one stuck ticket can't burn through the queue. Read its log.

Logs go to `.sandcastle/logs/`; the runner prints the live one's path. What the agent is told is in `prompt.md`.

## Model and effort

**Every role runs on the same model; the effort differs by role** (the owner's ruling, 2026-12-10; `models.mts` is the one table): the builder and the walker run at `medium` — the model's default effort — the reviewers at `max`, and the merger at `max`.

| Role | Model | Effort |
| --- | --- | --- |
| implementer | `opencode-go/muse-ember-1.1-free` | `medium` |
| reviewer (both code-review sub-agents) | `opencode-go/muse-ember-1.1-free` | `max` |
| merger (a sub-agent merging or resolving a merge) | `opencode-go/muse-ember-1.1-free` | `max` |
| walker (the browser walk sub-agent) | `opencode-go/muse-ember-1.1-free` | `medium` |

The effort rides on the model string (`provider/model#variant`), the form `opencode run --model` documents; the implementer and walker therefore run as `opencode-go/muse-ember-1.1-free#medium`, the reviewers and merger as `opencode-go/muse-ember-1.1-free#max`. The banner `--list` prints is read from the same table.

Overrides, for the day a model stops mid-run:

- `--model <name>` / `SANDCASTLE_MODEL`: replaces the model for every role.
- `--effort <level>` / `SANDCASTLE_EFFORT`: replaces the effort for every role (`low`, `medium`, `high`, `xhigh`, `max`; this model's variants are `low`, `medium`, `high`, `max`, and `xhigh` maps onto `max`).
- `SANDCASTLE_MODEL_<ROLE>` / `SANDCASTLE_VARIANT_<ROLE>` (`IMPLEMENTER`, `REVIEWER`, `MERGER`, `WALKER`): moves one role without touching the rest, and wins over the all-roles names.

A model string that already carries a `#variant` is taken as written.

## Running without a container

- **Permissions.** The OpenCode adapter (opencode.mts) adds `--auto`, which approves permissions the user's configuration does not explicitly deny. With no sandbox, an unattended run otherwise stops at its first tool prompt. The ticket prompt's guardrails still apply.
- **Login.** The agent uses the existing OpenCode account and provider configuration; no token is stored in the repo and no `.env` is needed for the model itself.
- **Git config.** Sandcastle writes `git config --global` at every run. The runner points those writes at a private file that includes your `~/.gitconfig`, so yours stays untouched.
- **Dependencies.** Each committed app's `node_modules` is cloned into the worktree (APFS copy-on-write: seconds, no extra disk), except this tooling's own. If a ticket changes dependencies, run `npm install` in that app afterwards.
- **The app does not exist yet.** The first ticket (#2, sign-in and the handed-over Contact us Form) scaffolds the website at the repo root per prompt.md; until then there is no node_modules to copy and the agent installs its own.

## When something stops

Ctrl-C stops the agent. Its worktree and branch stay behind for inspection:

```bash
git worktree list                      # leftovers live under .sandcastle/worktrees/
git worktree remove --force <path>     # then: git branch -D <branch>
```

Before each ticket the runner stashes uncommitted edits in the checkout, including untracked files, so the merge can land, then puts them back. If those edits touch the same lines as the ticket, they stay in the stash (`git stash list`) and the queue continues. A merge that fails for another reason still keeps the agent's branch and names the `git merge` to run.

A session can also end on its own. When an agent ends its turn to wait on subagents or background commands and they take more than about ten minutes, the headless `opencode run` exits and takes them with it. Its uncommitted work stays in its worktree, which the runner names ("worktree has uncommitted changes at …"), and the next session starts from the last commit. `prompt.md` tells agents to build in the foreground and commit as they go for this reason.
