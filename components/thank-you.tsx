import type { ThankYouBlock } from "@/lib/service";

export function ThankYouBlocks({
  blocks,
  answers,
}: {
  blocks: ThankYouBlock[];
  // Question id -> the answer from this Submission. Without answers (the
  // Account's own view) a mention shows the Question's prompt.
  answers?: Map<string, string>;
}) {
  if (!blocks.some((block) => block.kind !== "break")) {
    return <p className="thanks-line">Thanks, your response has been sent.</p>;
  }

  const lines: ThankYouBlock[][] = [[]];
  for (const block of blocks) {
    if (block.kind === "break") lines.push([]);
    else lines[lines.length - 1]?.push(block);
  }

  return (
    <>
      {lines.map((line, index) => (
        <p className="thanks-line" key={index}>
          {line.map((block) =>
            block.kind === "mention" ? (
              <span className="mention" key={block.id}>
                {answers ? (answers.get(block.questionId) ?? "") : block.prompt}
              </span>
            ) : (
              <span key={block.id}>{block.kind === "text" ? block.text : null}</span>
            ),
          )}
        </p>
      ))}
    </>
  );
}
