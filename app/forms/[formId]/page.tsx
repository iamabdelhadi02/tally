import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { RefusalAlert } from "@/components/refusal";
import { Shell } from "@/components/shell";
import { ThankYouBlocks } from "@/components/thank-you";
import {
  addableKinds,
  currentAccount,
  readForm,
  type QuestionKind,
} from "@/lib/service";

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

export default async function FormPage({
  params,
  searchParams,
}: {
  params: Promise<{ formId: string }>;
  searchParams: Promise<{ refused?: string }>;
}) {
  if (!(await currentAccount())) redirect("/");

  const { formId } = await params;
  const { refused } = await searchParams;
  const form = readForm(formId);
  if (!form) notFound();

  return (
    <Shell>
      <Link className="back-link" href="/forms">
        Forms
      </Link>
      <h1>{form.title}</h1>
      {refused === "title" ? <RefusalAlert message="A Form needs a title." /> : null}
      {refused === "prompt" ? <RefusalAlert message="A Question needs a prompt." /> : null}
      {refused === "question" ? (
        <RefusalAlert message="That Question was not added." />
      ) : null}
      <section className="block" aria-labelledby="title-heading">
        <h2 id="title-heading">Title</h2>
        <form
          className="surface editor-form"
          method="post"
          action={`/forms/${form.id}/update`}
          noValidate
        >
          <label>
            Form title
            <input
              className="field"
              name="title"
              type="text"
              autoComplete="off"
              defaultValue={form.title}
            />
          </label>
          <button className="btn" type="submit">
            Save Form
          </button>
        </form>
      </section>
      <section className="block" aria-labelledby="public-link-heading">
        <h2 id="public-link-heading">Public link</h2>
        <a className="public-link" href={`/f/${form.id}`}>
          /f/{form.id}
        </a>
      </section>
      <section className="block" aria-labelledby="questions-heading">
        <h2 id="questions-heading">Questions</h2>
        <ol className="question-list" aria-label="Questions">
          {form.questions.map((question) => (
            <li className="question" key={question.id}>
              <div className="question-heading">
                <p className="meta">
                  <span>{kindLabel[question.kind]}</span>
                  <span>{question.required ? "Required" : "Not required"}</span>
                </p>
              </div>
              {question.kind === "single_choice" ? (
                <h3>{question.prompt}</h3>
              ) : (
                <form
                  className="prompt-form"
                  method="post"
                  action={`/forms/${form.id}/questions/${question.id}/prompt`}
                >
                  <label>
                    Question prompt
                    <input
                      className="field"
                      name="prompt"
                      type="text"
                      autoComplete="off"
                      defaultValue={question.prompt}
                    />
                  </label>
                  <button className="btn-secondary" type="submit">
                    Save prompt
                  </button>
                </form>
              )}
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
        <div className="add-question-row" aria-label="Add a Question">
          {addableKinds.map((kind) => (
            <form key={kind} method="post" action={`/forms/${form.id}/questions`}>
              <input type="hidden" name="kind" value={kind} />
              <button className="btn-secondary" type="submit">
                Add {kindLabel[kind]} question
              </button>
            </form>
          ))}
        </div>
      </section>
      <section className="block" aria-labelledby="thanks-heading">
        <h2 id="thanks-heading">Thank-you page</h2>
        <div className="thanks">
          <ThankYouBlocks blocks={form.thankYou} />
        </div>
      </section>
      <section className="block" aria-labelledby="submissions-heading">
        <h2 id="submissions-heading">Submissions</h2>
        <ol className="submission-list" aria-label="Submissions">
          {form.submissions.map((submission) => (
            <li className="submission" key={submission.id}>
              <div className="submission-heading">
                <time dateTime={submission.createdAt}>{formatSubmitted(submission.createdAt)}</time>
                <form
                  method="post"
                  action={`/forms/${form.id}/submissions/${submission.id}/delete`}
                >
                  <button className="text-button delete-button" type="submit">
                    Delete
                  </button>
                </form>
              </div>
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
