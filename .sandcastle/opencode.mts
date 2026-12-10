import { opencode as sandcastleOpenCode, type AgentProvider } from "@ai-hero/sandcastle";

/**
 * Sandcastle's `opencode` agent, adapted to this machine's opencode CLI
 * (v2.5.1).
 *
 * Two differences from the provider sandcastle ships:
 *
 * - `--auto` is added. With `noSandbox()` sandcastle passes no permission flag
 *   (`dangerouslySkipPermissions` is false because the sandbox tag is `none`), and an AFK
 *   `opencode run` then stops at the first tool it would have asked about. `--auto`
 *   approves every permission the user's config does not explicitly deny. There is no
 *   container either way, and the prompt's guardrails (nothing pushed, no hosted service,
 *   no key printed) still hold.
 * - The variant rides on the model (`provider/model#variant`), not `--variant`, which
 *   this CLI does not know.
 *
 * The stream-json parser and the argv prompt are the provider sandcastle ships.
 */
export const opencode = (
  model: string,
  options?: { variant?: string },
): AgentProvider => {
  const qualified = options?.variant ? `${model}#${options.variant}` : model;
  const provider = sandcastleOpenCode(qualified);
  return {
    ...provider,
    buildPrintCommand: (args) => {
      const built = provider.buildPrintCommand({
        ...args,
        dangerouslySkipPermissions: false,
      });
      return {
        ...built,
        command: built.command.replace("--format json", "--format json --auto"),
      };
    },
  };
};
