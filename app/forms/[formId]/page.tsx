import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Icon, type IconName } from "@/components/icon";
import { RefusalAlert } from "@/components/refusal";
import { Shell } from "@/components/shell";
import { ThankYouBlocks } from "@/components/thank-you";
import {
  addableKinds,
  currentAccount,
  minOptions,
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

const kindIcon: Record<QuestionKind, IconName> = {
  short_text: "short",
  long_text: "long",
  single_choice: "choice",
  email: "email",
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
    <Shell width="book">
      <div className="book">
      <div className="book-head">
      <Link className="back-link" href="/forms">
        <Icon name="back" />
        Forms
      </Link>
      <h1 className="pushed-title">{form.title}</h1>
      </div>
      <div className="book-document">
      <section className="block" aria-labelledby="questions-heading">
        <h2 id="questions-heading">Questions</h2>
        {refused === "prompt" ? <RefusalAlert message="A Question needs a prompt." /> : null}
        {refused === "question" ? (
          <RefusalAlert message="That Question was not added." />
        ) : null}
        {refused === "min-options" ? (
          <RefusalAlert
            message={`A Single choice needs at least ${minOptions} Options.`}
          />
        ) : null}
        {refused === "option-label" ? (
          <RefusalAlert message="An Option needs a label." />
        ) : null}
        <ol className="question-list" aria-label="Questions">
          {form.questions.map((question, index) => (
            <li className="question" key={question.id}>
              <div className="question-heading">
                <p className="kind-chip">
                  <Icon name={kindIcon[question.kind]} />
                  <span>{kindLabel[question.kind]}</span>
                </p>
                <p className="meta">
                  <span>{question.required ? "Required" : "Not required"}</span>
                </p>
              </div>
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
                <button className="btn-secondary btn-quiet" type="submit">
                  Save prompt
                </button>
              </form>
              <div className="question-controls">
                <form
                  method="post"
                  action={`/forms/${form.id}/questions/${question.id}/required`}
                >
                  <input
                    type="hidden"
                    name="required"
                    value={question.required ? "false" : "true"}
                  />
                  <button className="btn-secondary btn-quiet" type="submit">
                    {question.required ? "Mark not required" : "Mark required"}
                  </button>
                </form>
                {(["earlier", "later"] as const).map((direction) => (
                  <form
                    key={direction}
                    method="post"
                    action={`/forms/${form.id}/questions/${question.id}/move`}
                  >
                    <input type="hidden" name="direction" value={direction} />
                    <button
                      className="btn-secondary btn-quiet"
                      type="submit"
                      disabled={
                        direction === "earlier"
                          ? index === 0
                          : index === form.questions.length - 1
                      }
                    >
                      <Icon name={direction === "earlier" ? "up" : "down"} />
                      Move {direction}
                    </button>
                  </form>
                ))}
                <form method="post" action={`/forms/${form.id}/questions/${question.id}/remove`}>
                  <button className="btn-secondary btn-quiet delete-button" type="submit">
                    <Icon name="trash" />
                    Remove question
                  </button>
                </form>
              </div>
              {question.kind === "single_choice" ? (
                <>
                  <ul className="choice-list" aria-label="Options">
                    {question.options.map((option) => (
                      <li className="choice-card option-row" key={option.id}>
                        <span className="choice-mark" aria-hidden="true" />
                        <form
                          className="option-form"
                          method="post"
                          action={`/forms/${form.id}/questions/${question.id}/options/${option.id}/label`}
                        >
                          <label>
                            Option label
                            <input
                              className="field"
                              name="label"
                              type="text"
                              autoComplete="off"
                              defaultValue={option.label}
                            />
                          </label>
                          <button className="btn-secondary btn-quiet" type="submit">
                            Save option
                          </button>
                        </form>
                        <form
                          method="post"
                          action={`/forms/${form.id}/questions/${question.id}/options/${option.id}/remove`}
                        >
                          <button className="text-button delete-button" type="submit">
                            Remove option
                          </button>
                        </form>
                      </li>
                    ))}
                  </ul>
                  <form
                    className="add-option-row"
                    method="post"
                    action={`/forms/${form.id}/questions/${question.id}/options`}
                  >
                    <button className="btn-secondary btn-quiet" type="submit">
                      Add Option
                    </button>
                  </form>
                </>
              ) : (
                <div
                  className={
                    question.kind === "long_text"
                      ? "field field-long answer-preview"
                      : "field answer-preview"
                  }
                  aria-hidden="true"
                />
              )}
            </li>
          ))}
        </ol>
      </section>
      </div>
      <aside className="book-side">
      <section className="block" aria-labelledby="title-heading">
        <h2 id="title-heading">Title</h2>
        {refused === "title" ? <RefusalAlert message="A Form needs a title." /> : null}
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
          <Icon name="link" />
          /f/{form.id}
        </a>
      </section>
      <div className="add-question-row" aria-label="Add a Question">
        {addableKinds.map((kind) => (
          <form key={kind} method="post" action={`/forms/${form.id}/questions`}>
            <input type="hidden" name="kind" value={kind} />
            <button className="btn-secondary add-kind" type="submit">
              <Icon name={kindIcon[kind]} />
              Add {kindLabel[kind]} question
            </button>
          </form>
        ))}
      </div>
      </aside>
      <div className="book-rest">
      <section className="block" aria-labelledby="thanks-heading">
        <h2 id="thanks-heading">Thank-you page</h2>
        {refused === "thank-you-text" ? (
          <RefusalAlert message="A Thank-you page needs some text." />
        ) : null}
        {refused === "thank-you" ? (
          <RefusalAlert message="That Thank-you page change was not saved." />
        ) : null}
        <div className="thanks">
          <ThankYouBlocks blocks={form.thankYou} />
        </div>
        {form.thankYou.length > 0 ? (
          <ol className="thanks-blocks" aria-label="Thank-you page blocks">
            {form.thankYou.map((block) => (
              <li className="thanks-block" key={block.id}>
                {block.kind === "text" ? (
                  <form
                    className="prompt-form thanks-block-form"
                    method="post"
                    action={`/forms/${form.id}/thank-you/text/${block.id}`}
                  >
                    <label>
                      Thank-you text
                      <input
                        className="field"
                        name="text"
                        type="text"
                        autoComplete="off"
                        defaultValue={block.text}
                      />
                    </label>
                    <button className="btn-secondary btn-quiet" type="submit">
                      Save text
                    </button>
                  </form>
                ) : block.kind === "mention" ? (
                  <p className="thanks-block-note">
                    Mention: <span className="mention">{block.prompt}</span>
                  </p>
                ) : (
                  <p className="thanks-block-note">Line break</p>
                )}
                <form
                  method="post"
                  action={`/forms/${form.id}/thank-you/${block.id}/remove`}
                >
                  <button className="btn-secondary btn-quiet delete-button" type="submit">
                    Remove block
                  </button>
                </form>
              </li>
            ))}
          </ol>
        ) : null}
        <div className="surface editor-form thanks-editor">
          <form
            className="prompt-form thanks-block-form"
            method="post"
            action={`/forms/${form.id}/thank-you/text`}
          >
            <label>
              Thank-you page text
              <input className="field" name="text" type="text" autoComplete="off" />
            </label>
            <button className="btn-secondary btn-quiet" type="submit">
              Add text to Thank-you page
            </button>
          </form>
          {form.questions.length > 0 ? (
            <div className="thanks-mentions">
              <span className="thanks-mentions-label">Mention a Question</span>
              {form.questions.map((question) => (
                <form
                  key={question.id}
                  method="post"
                  action={`/forms/${form.id}/thank-you/mention`}
                >
                  <input type="hidden" name="questionId" value={question.id} />
                  <button className="btn-secondary btn-quiet" type="submit">
                    Mention {question.prompt}
                  </button>
                </form>
              ))}
            </div>
          ) : (
            <p className="thanks-block-note">Add a Question to mention it here.</p>
          )}
          {form.thankYou.length > 0 ? (
            <div className="thanks-mentions">
              <form method="post" action={`/forms/${form.id}/thank-you/break`}>
                <button className="btn-secondary btn-quiet" type="submit">
                  Add line break to Thank-you page
                </button>
              </form>
              <form method="post" action={`/forms/${form.id}/thank-you/remove-page`}>
                <button className="btn-secondary btn-quiet delete-button" type="submit">
                  Remove Thank-you page
                </button>
              </form>
            </div>
          ) : null}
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
      </div>
      </div>
    </Shell>
  );
}
