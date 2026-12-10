import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { currentAccount, readForm, type QuestionKind, type ThankYouBlock } from "@/lib/service";

export const dynamic = "force-dynamic";

const kindLabel: Record<QuestionKind, string> = {
  short_text: "Short text",
  long_text: "Long text",
  single_choice: "Single choice",
  email: "Email",
};

function formatSubmitted(iso: string) {
  const date = new Date(iso);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${date.getUTCDate()} ${months[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

function ThankYou({ blocks }: { blocks: ThankYouBlock[] }) {
  const lines: ThankYouBlock[][] = [[]];
  for (const block of blocks) {
    if (block.kind === "break") lines.push([]);
    else lines[lines.length - 1]?.push(block);
  }

  return lines.map((line, index) => (
    <p className="thanks-line" key={index}>
      {line.map((block, blockIndex) =>
        block.kind === "mention" ? (
          <span className="mention" key={blockIndex}>
            {block.prompt}
          </span>
        ) : (
          <span key={blockIndex}>{block.kind === "text" ? block.text : null}</span>
        ),
      )}
    </p>
  ));
}

export default async function FormPage({ params }: { params: Promise<{ formId: string }> }) {
  if (!(await currentAccount())) redirect("/");

  const { formId } = await params;
  const form = readForm(formId);
  if (!form) notFound();

  return (
    <Shell>
      <Link className="back-link" href="/forms">
        Forms
      </Link>
      <h1>{form.title}</h1>
      <section className="block" aria-labelledby="questions-heading">
        <h2 id="questions-heading">Questions</h2>
        <ol className="question-list" aria-label="Questions">
          {form.questions.map((question) => (
            <li className="question" key={question.id}>
              <div className="question-heading">
                <h3>{question.prompt}</h3>
                <p className="meta">
                  <span>{kindLabel[question.kind]}</span>
                  <span>{question.required ? "Required" : "Not required"}</span>
                </p>
              </div>
              {question.kind === "single_choice" ? (
                <ul className="choice-list" aria-label="Options">
                  {question.options.map((label) => (
                    <li className="choice-card" key={label}>
                      <span className="choice-mark" aria-hidden="true" />
                      {label}
                    </li>
                  ))}
                </ul>
              ) : (
                <div
                  className={question.kind === "long_text" ? "field field-long" : "field"}
                  aria-hidden="true"
                />
              )}
            </li>
          ))}
        </ol>
      </section>
      <section className="block" aria-labelledby="thanks-heading">
        <h2 id="thanks-heading">Thank-you page</h2>
        <div className="thanks">
          <ThankYou blocks={form.thankYou} />
        </div>
      </section>
      <section className="block" aria-labelledby="submissions-heading">
        <h2 id="submissions-heading">Submissions</h2>
        <ol className="submission-list" aria-label="Submissions">
          {form.submissions.map((submission) => (
            <li className="submission" key={submission.id}>
              <time dateTime={submission.createdAt}>{formatSubmitted(submission.createdAt)}</time>
              <dl className="answers">
                {submission.answers.map((answer) => (
                  <div key={answer.prompt}>
                    <dt>{answer.prompt}</dt>
                    <dd>{answer.value}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ol>
      </section>
    </Shell>
  );
}
