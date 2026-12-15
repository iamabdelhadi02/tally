import type { ThankYouResolution } from "@/lib/service";

// Renders an already-resolved Thank-you page (see resolveThankYou in
// lib/thank-you.ts): the fixed sentence when the Form has no page, or
// one paragraph per line with mentions already filled for the mode —
// the Question's prompt in the Account's preview, the Respondent's
// Submission answer (or blank) on the public thanks page.
export function ThankYouBlocks({ resolution }: { resolution: ThankYouResolution }) {
  if (resolution.kind === "default") {
    return <p className="thanks-line">{resolution.sentence}</p>;
  }

  return (
    <>
      {resolution.lines.map((line, index) => (
        <p className="thanks-line" key={index}>
          {line.map((segment) =>
            segment.kind === "mention" ? (
              <span className="mention" key={segment.id}>
                {segment.text}
              </span>
            ) : (
              <span key={segment.id}>{segment.text}</span>
            ),
          )}
        </p>
      ))}
    </>
  );
}
