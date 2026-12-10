# Your ticket

You are an AFK agent: nobody can answer a question until you stop. This session's whole job is one ticket, GitHub issue #{{ISSUE_NUMBER}} — "{{ISSUE_TITLE}}":

!`gh issue view {{ISSUE_NUMBER}} --comments`

Its parent spec is {{PARENT}} (`gh issue view` it too when it is not "none"): the ticket is one slice of it, and its Implementation and Testing Decisions bind this ticket. The queue you are not working is `gh issue list --state open --label ready-for-agent`, so you can tell your scope from the others'.

# Where you are

A git worktree of the Tally repo, on branch `{{SOURCE_BRANCH}}`. When you finish, the runner merges your commits into `{{TARGET_BRANCH}}`. Your work ends at the commit: pushing and remotes belong to the user. GitHub issue state (comments, closing, labels) is the one exception: step 6 uses `gh` from this worktree, as docs/agents/issue-tracker.md describes.

!`git status --short`

Recent commits, yours included if an earlier session already started this ticket:

!`git log --oneline -12`

`.sandcastle/` at the repo root is the runner's own tooling. Do not edit it, and never stage its `node_modules`, `logs`, or `worktrees`.

# Working headless

Nothing wakes this session once it goes quiet. If you end your turn to wait on subagents or background commands and they take more than about ten minutes, the session shuts down and takes them with it. Whatever you had not committed is out of reach: the next session starts from your last commit.

- Build in this thread. Don't hand the ticket's work to subagents or background commands and then end your turn to wait for them. The `code-review` skill's two reviewers, a merger resolving a merge, and step 3's browser walker are the exceptions: they report back within minutes, so give the walker one ticket's screens per call. The walker uses `model: "{{WALK_MODEL}}"` and `effort: "{{WALK_EFFORT}}"`.
- Run tests and checks in the foreground. Split a suite by folder if one run would outlast the Bash timeout. Keep background commands for servers nothing waits on, such as the dev server.
- Commit each part once its checks pass, so a later session can pick up where you stopped.

# The Service

Tally is a simplified form builder a reviewer signs in to: one seeded Account, no signup, Forms of ordered Questions (Short text, Long text, Single choice, Email), a public link per Form, Submissions, and a Thank-you page that may mention a Question. The glossary in `CONTEXT.md` is the language — Account, Form, Question, Respondent, Submission; never "User". The accepted ADR in `docs/adr/` ("Tally's patterns, Naya's look") binds interaction and look: Tally's document pattern, a rebuilt Naya look (pearl page, white surfaces, tall fields, choice cards, Geist), and no copied source from any repo. Payments, subscriptions, pricing, a phone app, and Naya's ride-hailing product are outside the Service.

If the repo has no app yet, this ticket scaffolds the website at the repo root (Next.js + TypeScript per the ADR's look), with the app's own root `package.json` carrying its `build`, `test`, `lint`, and `typecheck` scripts. The parent spec's Implementation Decisions bind the shape: a website, one address for the Account and one public link per Form, a single persistent store seeded with the one Account and the handed-over Contact us Form, and no registration. Its Testing Decisions name the one test seam — behavior an Account or a Respondent can observe at the Service boundary (what a screen shows, what is refused, what is saved). Test there; do not add unit tests of internal modules as a second seam.

Guardrails: a credential's value lives only in an ignored `.env` file and is never printed, logged, pasted or committed; nothing is pushed; the hosted anything is never changed. Where a ticket leaves a choice, take the option a reviewer of this assignment would expect.

# Steps

1. **Read** the ticket, its parent spec above, `CONTEXT.md`, the ADRs in `docs/adr/`, `docs/agents/issue-tracker.md`, and the code the ticket touches. Done when you know which change and which check will prove each acceptance criterion.
2. **Build** the ticket, and only the ticket. Use the `tdd` skill at the Service-boundary seam wherever the ticket or its spec names behavior to prove.
3. **Verify** with the app's checks, as its root `package.json` scripts define them (`build`, `test`, `lint`, `typecheck` — create the ones the app needs and keep them honest); install the app's dependencies first if they are missing or stale. **The browser walk** runs on {{WALK_MODEL}} at {{WALK_EFFORT}} effort, and only when the ticket's criteria can be seen nowhere but in a browser: a new or changed screen, a sign-in or public-link flow, a state a Respondent meets. Refusals and rules the Service-boundary suite already proves need no walk. First write the walk down: the routes to open (signed in, and signed out for the public link), the labels to look for, the words to type or select, what each step should show, and at most 3 screenshot names. Then one Agent call with `model: "{{WALK_MODEL}}"` and `effort: "{{WALK_EFFORT}}"` starts the app's dev server, runs those steps in a real browser (the browser tools its session provides; if it has none, it reports that and returns the written walk unrun, which is a parked ticket, not a pass), and reports pass or fail per step with the labels it saw. Its limits, which you pass on in its brief: about 10 minutes at most; at most 3 screenshots in all, re-checks included, only of screens the ticket adds or changes, judged by eye; labels before shots. Never drive a browser from this session yourself. Fix what fails, and send the walker back once, only to re-check what failed (SendMessage). A look you would like better is not a failure: note it in the closing comment instead of another round. Done when every check passes and every acceptance criterion holds.
4. **Commit** as a conventional commit, `type(scope): what changed`, with a body that names the issue number, the decisions you made, and what the next ticket should know. Stage your files by name.
5. **Review** with the `code-review` skill: fixed point `{{TARGET_BRANCH}}`, spec GitHub issue #{{ISSUE_NUMBER}} and its parent. Its two reviewers run on {{REVIEW_MODEL}} at {{REVIEW_EFFORT}} effort: give both sub-agent calls `model: "{{REVIEW_MODEL}}"` and `effort: "{{REVIEW_EFFORT}}"`. When a sub-agent merges a branch or resolves a merge, that merger runs on `{{MERGE_MODEL}}` at `{{MERGE_EFFORT}}` effort: `model: "{{MERGE_MODEL}}"`, `effort: "{{MERGE_EFFORT}}"`. The browser walk stays on `{{WALK_MODEL}}`. Fix what the review finds, verify again, and commit.
6. **Close** the ticket on GitHub, as docs/agents/issue-tracker.md describes: comment on issue #{{ISSUE_NUMBER}} with a concise summary (the checks you ran and their result, the walk's verdict where one ran, what the review found and what you fixed), then close it (`gh issue close {{ISSUE_NUMBER}} --comment …`). Close only when every acceptance criterion holds and the tree is committed clean; the runner merges your commits immediately after you finish. Done when the issue is closed and `git status --short` prints nothing: delete scratch files you made rather than committing them.

# When you're stuck

**Park** a ticket that needs a decision, an input or a hands-on step from the user: comment on the issue with exactly what is needed, remove the `ready-for-agent` label (`gh issue edit {{ISSUE_NUMBER}} --remove-label ready-for-agent`), and add `needs-info` (create that label first if the repo does not have it). Commit only work that passes its checks. A parked ticket drops out of the queue; its dependents stay blocked on it.

# Finish

When the ticket is closed (even if it already was when you started) or parked as above, output:

<promise>COMPLETE</promise>
