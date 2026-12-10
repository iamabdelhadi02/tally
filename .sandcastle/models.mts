/**
 * **Which model each role runs, and how hard it thinks** — one table, because
 * it is one decision (the owner's ruling, 2026-12-10).
 *
 * Every role the Sandcastle runs is on the **same model** — Muse Ember 1.1
 * Free (`opencode-go/muse-ember-1.1-free`) — and what differs is the effort
 * (the owner's ruling, 2026-12-10, revised the same day): the builder and
 * the walker run at `medium` (the model's default effort), the reviewers at
 * `max`, and the merger stays at `max`.
 *
 * | Role | Model | Effort |
 * | --- | --- | --- |
 * | implementer | `opencode-go/muse-ember-1.1-free` | `medium` |
 * | reviewer (both code-review sub-agents) | `opencode-go/muse-ember-1.1-free` | `max` |
 * | merger (a sub-agent merging or resolving a merge) | `opencode-go/muse-ember-1.1-free` | `max` |
 * | walker (the browser walk sub-agent) | `opencode-go/muse-ember-1.1-free` | `medium` |
 *
 * **The effort is written the way the CLI documents it.** `opencode run`'s own
 * help states the model as `provider/model#variant` (`--model`), and this
 * model takes the variants `low`, `medium`, `high` and `max`; so a role's
 * model string is `provider/model#effort`, not a separate flag. A model
 * string that already carries a `#variant` is taken as written — an
 * override means what it says. Verified on this machine (2026-12-10): the
 * bare name, `#medium` and `#max` all run.
 *
 * **Overrides, and what they are for.** `SANDCASTLE_MODEL` replaces the model
 * for **every** role; `SANDCASTLE_EFFORT` replaces the effort for every role.
 * One role can be moved without touching the rest with
 * `SANDCASTLE_MODEL_<ROLE>` and `SANDCASTLE_VARIANT_<ROLE>`. The runner's
 * `--model` / `--effort` flags set the all-roles names. Nothing here reads a
 * secret or a path.
 */

/** The model every role runs unless it is overridden. */
export const FLEET_MODEL = "opencode-go/muse-ember-1.1-free";

export type Role = "implementer" | "reviewer" | "merger" | "walker";

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

/** The effort each role reasons at — the table in this file's header. */
const EFFORT: Readonly<Record<Role, Effort>> = {
  implementer: "medium",
  reviewer: "max",
  merger: "max",
  walker: "medium",
};

/** An environment answer, or `undefined` — empty is not an override. */
function env(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

/** The model a role runs, without its variant. */
export function modelFor(role: Role): string {
  return (
    env(`SANDCASTLE_MODEL_${role.toUpperCase()}`) ??
    env("SANDCASTLE_MODEL") ??
    FLEET_MODEL
  );
}

/** The effort a role reasons at — `medium` or `max` by default (an override may name others; `variantOf` maps them). */
export function effortFor(role: Role): string {
  return (
    env(`SANDCASTLE_VARIANT_${role.toUpperCase()}`) ??
    env("SANDCASTLE_EFFORT") ??
    EFFORT[role]
  );
}

/**
 * This model takes the variants `low`, `medium`, `high` and `max`, passed
 * through as written; `xhigh` maps onto `max`, and an unknown effort falls
 * back to `high` rather than naming a variant the CLI may refuse. A model
 * that already names its variant needs none.
 */
export const variantOf = (
  model: string,
  effort: string,
): "low" | "medium" | "high" | "max" | undefined => {
  if (model.includes("#")) return undefined;
  return effort === "low" || effort === "medium" || effort === "high"
    ? effort
    : effort === "xhigh" || effort === "max"
      ? "max"
      : "high";
};

/**
 * The string OpenCode takes on `--model` — `provider/model#variant`, as its
 * help documents. A model that already names its variant is used as it stands.
 */
export function modelSpecFor(role: Role): string {
  const model = modelFor(role);
  const variant = variantOf(model, effortFor(role));
  return variant ? `${model}#${variant}` : model;
}

/**
 * The reviewers, the merger, and the browser walk, as prompt.md's sub-agent
 * calls name them: a bare model plus its effort, passed separately.
 */
export const subAgents = () => ({
  REVIEW_MODEL: modelFor("reviewer"),
  REVIEW_EFFORT: effortFor("reviewer"),
  MERGE_MODEL: modelFor("merger"),
  MERGE_EFFORT: effortFor("merger"),
  WALK_MODEL: modelFor("walker"),
  WALK_EFFORT: effortFor("walker"),
});
