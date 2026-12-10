import assert from "node:assert/strict";
import { test } from "node:test";
import {
  effortFor,
  modelFor,
  modelSpecFor,
  subAgents,
  variantOf,
  FLEET_MODEL,
  type Role,
} from "./models.mts";

const ROLES: Role[] = ["implementer", "reviewer", "merger", "walker"];

/** Run `fn` with the given SANDCASTLE_* env, then put the environment back. */
const withEnv = (overrides: Record<string, string>, fn: () => void) => {
  const saved = new Map<string, string | undefined>();
  for (const name of Object.keys(overrides)) {
    saved.set(name, process.env[name]);
    process.env[name] = overrides[name];
  }
  try {
    fn();
  } finally {
    for (const [name, value] of saved)
      value === undefined
        ? delete process.env[name]
        : (process.env[name] = value);
  }
};

/** The owner's table: builder and walker at medium, reviewers and merger at max. */
const DEFAULT_EFFORT: Record<Role, string> = {
  implementer: "medium",
  reviewer: "max",
  merger: "max",
  walker: "medium",
};

test("every role runs Muse Ember by default, builder and walker at medium, reviewers at max", () => {
  assert.equal(FLEET_MODEL, "opencode-go/muse-ember-1.1-free");
  for (const role of ROLES) {
    assert.equal(modelFor(role), "opencode-go/muse-ember-1.1-free", role);
    assert.equal(effortFor(role), DEFAULT_EFFORT[role], role);
    assert.equal(
      modelSpecFor(role),
      `opencode-go/muse-ember-1.1-free#${DEFAULT_EFFORT[role]}`,
      role,
    );
  }
});

test("the sub-agents prompt.md names are the same model, reviewers at max, walker at medium", () => {
  const agents = subAgents();
  assert.deepEqual(agents, {
    REVIEW_MODEL: "opencode-go/muse-ember-1.1-free",
    REVIEW_EFFORT: "max",
    MERGE_MODEL: "opencode-go/muse-ember-1.1-free",
    MERGE_EFFORT: "max",
    WALK_MODEL: "opencode-go/muse-ember-1.1-free",
    WALK_EFFORT: "medium",
  });
});

test("SANDCASTLE_MODEL replaces the model for every role, keeping each role's effort", () => {
  withEnv({ SANDCASTLE_MODEL: "opencode-go/some-other-model" }, () => {
    for (const role of ROLES)
      assert.equal(
        modelSpecFor(role),
        `opencode-go/some-other-model#${DEFAULT_EFFORT[role]}`,
        role,
      );
  });
});

test("SANDCASTLE_EFFORT replaces the effort for every role", () => {
  withEnv({ SANDCASTLE_EFFORT: "high" }, () => {
    for (const role of ROLES)
      assert.equal(
        modelSpecFor(role),
        "opencode-go/muse-ember-1.1-free#high",
        role,
      );
  });
});

test("a per-role model or variant moves only that role", () => {
  withEnv(
    {
      SANDCASTLE_MODEL_WALKER: "opencode-go/walk-model",
      SANDCASTLE_VARIANT_REVIEWER: "low",
    },
    () => {
      assert.equal(
        modelSpecFor("walker"),
        "opencode-go/walk-model#medium",
      );
      assert.equal(
        modelSpecFor("reviewer"),
        "opencode-go/muse-ember-1.1-free#low",
      );
      assert.equal(
        modelSpecFor("implementer"),
        "opencode-go/muse-ember-1.1-free#medium",
      );
      assert.equal(
        modelSpecFor("merger"),
        "opencode-go/muse-ember-1.1-free#max",
      );
    },
  );
});

test("a model that already names its variant is taken as written", () => {
  withEnv(
    { SANDCASTLE_MODEL: "opencode-go/muse-ember-1.1-free#high" },
    () => {
      for (const role of ROLES)
        assert.equal(
          modelSpecFor(role),
          "opencode-go/muse-ember-1.1-free#high",
          role,
        );
    },
  );
});

test("efforts map onto the variants this provider offers", () => {
  assert.equal(variantOf("opencode-go/muse-ember-1.1-free", "low"), "low");
  assert.equal(variantOf("opencode-go/muse-ember-1.1-free", "medium"), "medium");
  assert.equal(variantOf("opencode-go/muse-ember-1.1-free", "high"), "high");
  assert.equal(variantOf("opencode-go/muse-ember-1.1-free", "xhigh"), "max");
  assert.equal(variantOf("opencode-go/muse-ember-1.1-free", "max"), "max");
  assert.equal(
    variantOf("opencode-go/muse-ember-1.1-free#max", "low"),
    undefined,
  );
});
