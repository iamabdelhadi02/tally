import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { CopyLinkButton } from "@/components/copy-link";
import { Icon, type IconName } from "@/components/icon";
import { RefusalAlert } from "@/components/refusal";
import { Shell } from "@/components/shell";
import { ThankYouBlocks } from "@/components/thank-you";
import { editRefusals, isEditRefusal } from "@/lib/editing";
import {
  addableKinds,
  currentAccount,
  minOptions,
  readForm,
  readFormHeader,
  resolveThankYou,
  type QuestionKind,
} from "@/lib/service";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ formId: string }>;
}): Promise<Metadata> {
  const { formId } = await params;
  const form = readFormHeader(formId);
  return { title: form ? form.title : "Form" };
}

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

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatSubmitted(iso: string) {
  const date = new Date(iso);
  return `${date.getUTCDate()} ${months[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export default async function FormPage({
  params,
  searchParams,
}: {
  params: Promise<{ formId: string }>;
  searchParams: Promise<{ refused?: string; saved?: string }>;
}) {
  if (!(await currentAccount())) redirect("/");

  const { formId } = await params;
  const { refused, saved } = await searchParams;
  // The refusal vocabulary lives in lib/editing.ts; an unrecognized
  // value is simply not an editor refusal and shows no alert.
  const refusedReason = isEditRefusal(refused) ? refused : undefined;
  const form = readForm(formId);
  if (!form) notFound();

  const savedMessage =
    saved === "created"
      ? "Form created. Add your first question."
      : saved
        ? "Changes saved."
        : null;

  return (
    <Shell width="book" current="section">
      <header className="editor-head">
        <div className="editor-title-row">
          <div className="editor-title-block">
            <h1 className="sr-only">{form.title}</h1>
            <form
              className="title-form"
              method="post"
              action={`/forms/${form.id}/update`}
              noValidate
            >
              <label className="title-field">
                <span className="title-caption">Form title</span>
                <input
                  id={`form-title-${form.id}`}
                  className="title-input"
                  name="title"
                  type="text"
                  autoComplete="off"
                  defaultValue={form.title}
                  aria-invalid={refusedReason === editRefusals.title || undefined}
                  aria-describedby={refusedReason === editRefusals.title ? "form-title-error" : undefined}
                />
              </label>
              <button className="btn btn-quiet title-save" type="submit">
                <Icon name="check" />
                Save Form
              </button>
            </form>
          </div>
          <a
            className="btn btn-secondary editor-open"
            href={`/f/${form.id}`}
            target="_blank"
            rel="noreferrer"
          >
            Open form
            <Icon name="arrow-up-right" />
          </a>
        </div>

        <div className="editor-meta">
          <span className="live-pill">
            <span className="status-dot" aria-hidden="true" />
            Live
          </span>
          <a className="public-link" href={`/f/${form.id}`}>
            <Icon name="link" />
            <span>/f/{form.id}</span>
          </a>
          <CopyLinkButton path={`/f/${form.id}`} />
          <span className="editor-meta-sep" aria-hidden="true" />
          <span className="editor-meta-item">
            <strong>{form.questions.length}</strong>{" "}
            {form.questions.length === 1 ? "question" : "questions"}
          </span>
          <span className="editor-meta-item">
            <strong>{form.submissions.length}</strong>{" "}
            {form.submissions.length === 1 ? "submission" : "submissions"}
          </span>
        </div>

        {refusedReason === editRefusals.title ? (
          <p id="form-title-error" className="form-alert" role="alert">
            <Icon name="alert" />
            <span>A Form needs a title.</span>
          </p>
        ) : null}

        {savedMessage ? (
          <p className="toast" role="status">
            <span className="toast-icon" aria-hidden="true">
              <Icon name="check" />
            </span>
            {savedMessage}
          </p>
        ) : null}
      </header>

      <div className="editor-layout">
        <aside className="editor-rail" aria-labelledby="add-question-heading">
          <div className="add-panel">
            <p className="add-kicker">Build</p>
            <h2 id="add-question-heading" className="add-title">
              Add a question
            </h2>
            <p className="add-copy">Pick a kind. It lands at the end of the page, ready to edit.</p>
            <div className="add-grid">
              {addableKinds.map((kind) => (
                <form key={kind} method="post" action={`/forms/${form.id}/questions`}>
                  <input type="hidden" name="kind" value={kind} />
                  <button
                    className="add-kind"
                    type="submit"
                    aria-label={`Add ${kindLabel[kind]} question`}
                  >
                    <span className="add-kind-icon" aria-hidden="true">
                      <Icon name={kindIcon[kind]} />
                    </span>
                    <span className="add-kind-label">{kindLabel[kind]}</span>
                  </button>
                </form>
              ))}
            </div>
            <p className="add-foot">You can reorder or remove questions at any time.</p>
          </div>
        </aside>

        <div className="editor-main">
          <nav className="editor-tabs" aria-label="Jump to a form section">
            <a className="editor-tab" href="#questions">
              <span>Questions</span>
              <span className="tab-count">{form.questions.length}</span>
            </a>
            <a className="editor-tab" href="#thank-you">
              <span>Thank-you page</span>
            </a>
            <a className="editor-tab" href="#submissions">
              <span>Submissions</span>
              <span className="tab-count">{form.submissions.length}</span>
            </a>
          </nav>

          <section id="questions" className="editor-section" aria-labelledby="questions-heading">
            <div className="section-head">
              <div>
                <h2 id="questions-heading" className="section-title">
                  Questions
                </h2>
                <p className="section-note">The page your respondent fills in, in this order.</p>
              </div>
              <span className="section-count">
                {form.questions.length} {form.questions.length === 1 ? "question" : "questions"}
              </span>
            </div>

            {refusedReason === editRefusals.prompt ? <RefusalAlert message="A Question needs a prompt." /> : null}
            {refusedReason === editRefusals.question ? (
              <RefusalAlert message="That Question was not added." />
            ) : null}
            {refusedReason === editRefusals.minOptions ? (
              <RefusalAlert message={`A Single choice needs at least ${minOptions} Options.`} />
            ) : null}
            {refusedReason === editRefusals.optionLabel ? <RefusalAlert message="An Option needs a label." /> : null}

            <ol className="question-list" aria-label="Questions">
              {form.questions.map((question, index) => (
                <li className="question" key={question.id} id={`question-${question.id}`}>
                  <div className="question-head">
                    <span className="question-index" aria-hidden="true">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="kind-chip">
                      <Icon name={kindIcon[question.kind]} />
                      <span>{kindLabel[question.kind]}</span>
                    </span>
                    <span
                      className={
                        question.required ? "req-state req-state--on" : "req-state"
                      }
                    >
                      {question.required ? "Required" : "Not required"}
                    </span>
                  </div>

                  <form
                    className="prompt-form"
                    method="post"
                    action={`/forms/${form.id}/questions/${question.id}/prompt`}
                  >
                    <label className="field-group prompt-field">
                      <span className="field-label">Question prompt</span>
                      <input
                        className="field prompt-input"
                        name="prompt"
                        type="text"
                        autoComplete="off"
                        defaultValue={question.prompt}
                      />
                    </label>
                    <button className="btn btn-quiet prompt-save" type="submit">
                      <Icon name="check" />
                      Save prompt
                    </button>
                  </form>

                  {question.kind === "single_choice" ? (
                    <div className="options-block">
                      <ul className="choice-list" aria-label="Options">
                        {question.options.map((option, optionIndex) => (
                          <li className="option-row" key={option.id}>
                            <span className="option-letter" aria-hidden="true">
                              {String.fromCharCode(65 + optionIndex)}
                            </span>
                            <form
                              className="option-form"
                              method="post"
                              action={`/forms/${form.id}/questions/${question.id}/options/${option.id}/label`}
                            >
                              <label className="option-label-field">
                                <span className="sr-only">Option label</span>
                                <input
                                  className="field option-input"
                                  name="label"
                                  type="text"
                                  autoComplete="off"
                                  defaultValue={option.label}
                                />
                              </label>
                              <button className="btn btn-quiet option-save" type="submit">
                                <Icon name="check" />
                                Save option
                              </button>
                            </form>
                            <form
                              method="post"
                              action={`/forms/${form.id}/questions/${question.id}/options/${option.id}/remove`}
                            >
                              <button
                                className="btn btn-quiet btn-option-remove"
                                type="submit"
                              >
                                <Icon name="trash" />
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
                        <button className="btn btn-secondary btn-small" type="submit">
                          <Icon name="plus" />
                          Add Option
                        </button>
                        <span className="options-hint">A Single choice needs at least two.</span>
                      </form>
                    </div>
                  ) : null}

                  <div className="question-controls" role="group" aria-label="Question actions">
                    <form
                      method="post"
                      action={`/forms/${form.id}/questions/${question.id}/required`}
                    >
                      <input
                        type="hidden"
                        name="required"
                        value={question.required ? "false" : "true"}
                      />
                      <button className="btn btn-quiet q-action" type="submit">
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
                          className="btn btn-quiet q-action"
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
                    <form
                      className="question-remove"
                      method="post"
                      action={`/forms/${form.id}/questions/${question.id}/remove`}
                    >
                      <button className="btn btn-quiet q-action q-action--danger" type="submit">
                        <Icon name="trash" />
                        Remove question
                      </button>
                    </form>
                  </div>
                </li>
              ))}
            </ol>

            {form.questions.length === 0 ? (
              <div className="empty-panel">
                <span className="empty-icon" aria-hidden="true">
                  <Icon name="plus" />
                </span>
                <h3>Your form is a blank page.</h3>
                <p>Add a question from the panel, and it will appear here.</p>
              </div>
            ) : null}
          </section>

          <section id="thank-you" className="editor-section" aria-labelledby="thanks-heading">
            <div className="section-head">
              <div>
                <h2 id="thanks-heading" className="section-title">
                  Thank-you page
                </h2>
                <p className="section-note">The only page a respondent sees after they send.</p>
              </div>
              <span className="section-count">
                {form.thankYou.length > 0 ? "Custom page" : "Default message"}
              </span>
            </div>

            {refusedReason === editRefusals.thankYouText ? (
              <RefusalAlert message="A Thank-you page needs some text." />
            ) : null}
            {refusedReason === editRefusals.thankYou ? (
              <RefusalAlert message="That Thank-you page change was not saved." />
            ) : null}

            <div className="thanks-studio paper-card">
              <div className="thanks-preview">
                <p className="preview-caption">
                  <span className="status-dot" aria-hidden="true" />
                  Respondent preview
                </p>
                <div className="thanks-preview-canvas">
                  <ThankYouBlocks
                    resolution={resolveThankYou(form.thankYou, { kind: "preview" })}
                  />
                </div>
              </div>

              <div className="thanks-editor">
                <div className="thanks-editor-head">
                  <h3>Write the page</h3>
                  <p>Mix your own words with the answers a respondent gave.</p>
                </div>

                {form.thankYou.length > 0 ? (
                  <ol className="thanks-blocks" aria-label="Thank-you page blocks">
                    {form.thankYou.map((block) => (
                      <li className="thanks-block" key={block.id}>
                        {block.kind === "text" ? (
                          <form
                            className="thanks-block-form"
                            method="post"
                            action={`/forms/${form.id}/thank-you/text/${block.id}`}
                          >
                            <label className="field-group">
                              <span className="field-label">Thank-you text</span>
                              <input
                                className="field"
                                name="text"
                                type="text"
                                autoComplete="off"
                                defaultValue={block.text}
                              />
                            </label>
                            <button className="btn btn-quiet thanks-block-save" type="submit">
                              <Icon name="check" />
                              Save text
                            </button>
                          </form>
                        ) : block.kind === "mention" ? (
                          <p className="thanks-block-note">
                            <span className="thanks-block-kind">Mention</span>
                            <span className="mention">{block.prompt}</span>
                          </p>
                        ) : (
                          <p className="thanks-block-note">
                            <span className="thanks-block-kind">Line break</span>
                          </p>
                        )}
                        <form
                          method="post"
                          action={`/forms/${form.id}/thank-you/${block.id}/remove`}
                        >
                          <button
                            className="btn btn-quiet q-action q-action--danger thanks-block-remove"
                            type="submit"
                          >
                            <Icon name="trash" />
                            Remove block
                          </button>
                        </form>
                      </li>
                    ))}
                  </ol>
                ) : null}

                <div className="thanks-add">
                  <form
                    className="thanks-text-form"
                    method="post"
                    action={`/forms/${form.id}/thank-you/text`}
                  >
                    <label className="field-group">
                      <span className="field-label">Thank-you page text</span>
                      <input
                        className="field"
                        name="text"
                        type="text"
                        autoComplete="off"
                        placeholder="e.g. Thanks for reaching out."
                      />
                    </label>
                    <button className="btn btn-secondary btn-small" type="submit">
                      <Icon name="plus" />
                      Add text to Thank-you page
                    </button>
                  </form>

                  {form.questions.length > 0 ? (
                    <div className="thanks-mentions">
                      <span className="thanks-mentions-label">Mention a Question</span>
                      <div className="mention-list">
                        {form.questions.map((question) => (
                          <form
                            key={question.id}
                            method="post"
                            action={`/forms/${form.id}/thank-you/mention`}
                          >
                            <input type="hidden" name="questionId" value={question.id} />
                            <button className="mention-button" type="submit">
                              <Icon name="plus" />
                              Mention {question.prompt}
                            </button>
                          </form>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="thanks-mentions-empty">Add a Question to mention it here.</p>
                  )}

                  {form.thankYou.length > 0 ? (
                    <div className="thanks-page-actions">
                      <form method="post" action={`/forms/${form.id}/thank-you/break`}>
                        <button className="btn btn-quiet q-action" type="submit">
                          <Icon name="plus" />
                          Add line break to Thank-you page
                        </button>
                      </form>
                      <form method="post" action={`/forms/${form.id}/thank-you/remove-page`}>
                        <button
                          className="btn btn-quiet q-action q-action--danger"
                          type="submit"
                        >
                          <Icon name="trash" />
                          Remove Thank-you page
                        </button>
                      </form>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </section>

          <section
            id="submissions"
            className="editor-section"
            aria-labelledby="submissions-heading"
          >
            <div className="section-head">
              <div>
                <h2 id="submissions-heading" className="section-title">
                  Submissions
                </h2>
                <p className="section-note">Newest first. Every answer stays readable.</p>
              </div>
              <span className="section-count">
                {form.submissions.length}{" "}
                {form.submissions.length === 1 ? "submission" : "submissions"}
              </span>
            </div>

            <ol className="submission-list" aria-label="Submissions">
              {form.submissions.map((submission) => (
                <li className="submission" key={submission.id}>
                  <div className="submission-heading">
                    <div className="submission-meta">
                      <span className="submission-mark" aria-hidden="true">
                        <Icon name="inbox" />
                      </span>
                      <time dateTime={submission.createdAt}>
                        {formatSubmitted(submission.createdAt)}
                      </time>
                    </div>
                    <form
                      method="post"
                      action={`/forms/${form.id}/submissions/${submission.id}/delete`}
                    >
                      <button className="btn btn-quiet q-action q-action--danger" type="submit">
                        <Icon name="trash" />
                        Delete
                      </button>
                    </form>
                  </div>
                  <dl className="answers">
                    {submission.answers.map((answer) => (
                      <div key={answer.questionId}>
                        <dt>{answer.prompt}</dt>
                        <dd>{answer.value}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ol>

            {form.submissions.length === 0 ? (
              <div className="empty-panel empty-panel--compact">
                <span className="empty-icon" aria-hidden="true">
                  <Icon name="inbox" />
                </span>
                <h3>No submissions yet.</h3>
                <p>Share the public link and the first reply will land here.</p>
              </div>
            ) : null}
          </section>
        </div>
      </div>
    </Shell>
  );
}
