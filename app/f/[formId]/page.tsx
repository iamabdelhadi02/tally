import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icon";
import { Wordmark } from "@/components/wordmark";
import {
  readForm,
  takeSubmissionDraft,
  type FormQuestion,
  type SubmissionRefusalReason,
} from "@/lib/service";

export const dynamic = "force-dynamic";

const refusalText: Record<SubmissionRefusalReason, string> = {
  required: "This question needs an answer.",
  email: "This answer is not an email address.",
  choice: "Choose exactly one option.",
  options: "This question needs at least two options before it can be sent.",
  no_questions: "This form has no questions, so it cannot be sent.",
};

function refusalFor(question: FormQuestion, refusals: Map<string, SubmissionRefusalReason>) {
  const reason = refusals.get(question.id);
  return reason ? refusalText[reason] : null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ formId: string }>;
}): Promise<Metadata> {
  const { formId } = await params;
  const form = readForm(formId);
  return form
    ? { title: form.title, description: `Answer ${form.title}.` }
    : { title: "This page is not here." };
}

export default async function PublicFormPage({
  params,
  searchParams,
}: {
  params: Promise<{ formId: string }>;
  searchParams: Promise<{ refused?: string }>;
}) {
  const { formId } = await params;
  const form = readForm(formId);
  if (!form) notFound();

  const query = await searchParams;
  const draft = query.refused ? takeSubmissionDraft(formId, query.refused) : null;
  const refusals = new Map<string, SubmissionRefusalReason>();
  const typedValues: Record<string, string> = {};
  if (draft) {
    for (const [key, value] of Object.entries(draft.values)) typedValues[key] = value;
    for (const entry of draft.refusals) {
      if (
        entry.reason !== "no_questions" &&
        Object.hasOwn(refusalText, entry.reason) &&
        form.questions.some((question) => question.id === entry.questionId)
      ) {
        refusals.set(entry.questionId, entry.reason);
      }
    }
  }
  const typedValue = (questionId: string) =>
    Object.hasOwn(typedValues, questionId) ? typedValues[questionId] : "";
  const hasErrors = refusals.size > 0;
  const hasRequired = form.questions.some((question) => question.required);
  const firstErrorId = form.questions.find((question) => refusals.has(question.id))?.id;

  return (
    <main className="public-page">
      <div className="public-wrap">
        <header className="public-top">
          <Wordmark />
          <span className="public-top-note">Shared form</span>
        </header>

        {form.questions.length === 0 ? (
          <article className="public-document">
            <header className="public-cover">
              <h1 className="public-title">{form.title}</h1>
              <p className="public-meta">This form isn’t taking answers yet.</p>
            </header>
            <div className="empty-panel empty-panel--center empty-panel--public">
              <span className="empty-icon" aria-hidden="true">
                <Icon name="doc" />
              </span>
              <h2>Nothing to answer yet.</h2>
              <p>{refusalText.no_questions}</p>
            </div>
          </article>
        ) : (
          <form
            className="public-document public-form"
            method="post"
            action={`/f/${form.id}/submit`}
            noValidate
          >
            <header className="public-cover">
              <h1 className="public-title">{form.title}</h1>
              <p className="public-meta">
                {form.questions.length} {form.questions.length === 1 ? "question" : "questions"}
                <span aria-hidden="true"> · </span>
                {hasRequired ? "Fields marked * are required." : "Every question is optional."}
              </p>
            </header>

            {hasErrors ? (
              <div className="form-alert form-alert--summary" role="alert">
                <Icon name="alert" />
                <span>
                  <strong>Your response wasn’t sent.</strong> Please fix the answers marked
                  below.
                </span>
              </div>
            ) : null}

            <ol className="public-questions">
              {form.questions.map((question) => {
                const error = refusalFor(question, refusals);
                const errorId = `q-${question.id}-error`;
                const label = (
                  <>
                    {question.prompt}
                    {question.required ? (
                      <>
                        <span className="req-star" aria-hidden="true">
                          {" "}
                          *
                        </span>
                        <span className="sr-only"> (Required)</span>
                      </>
                    ) : null}
                  </>
                );

                return (
                  <li className="public-question" key={question.id}>
                    {question.kind === "single_choice" ? (
                      <fieldset
                        className="public-fieldset"
                        aria-describedby={error ? errorId : undefined}
                        aria-required={question.required || undefined}
                      >
                        <legend className="public-question-label">{label}</legend>
                        <div className="choice-list public-choices">
                          {question.options.map((option, optionIndex) => (
                            <label className="choice-card" key={option.id}>
                              <input
                                type="radio"
                                name={question.id}
                                value={option.id}
                                autoFocus={question.id === firstErrorId && optionIndex === 0}
                                defaultChecked={
                                  typedValue(question.id) === option.id ||
                                  typedValue(question.id) === option.label
                                }
                              />
                              <span className="choice-radio" aria-hidden="true" />
                              <span className="choice-label">{option.label}</span>
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    ) : (
                      <label className="public-field">
                        <span className="public-question-label">{label}</span>
                        {question.kind === "long_text" ? (
                          <textarea
                            className={
                              error ? "field field-long public-input is-invalid" : "field field-long public-input"
                            }
                            name={question.id}
                            rows={4}
                            defaultValue={typedValue(question.id)}
                            aria-invalid={error ? true : undefined}
                            aria-describedby={error ? errorId : undefined}
                            required={question.required}
                            autoFocus={question.id === firstErrorId}
                          />
                        ) : (
                          <input
                            className={error ? "field public-input is-invalid" : "field public-input"}
                            name={question.id}
                            type={question.kind === "email" ? "email" : "text"}
                            autoComplete={question.kind === "email" ? "email" : "off"}
                            defaultValue={typedValue(question.id)}
                            aria-invalid={error ? true : undefined}
                            aria-describedby={error ? errorId : undefined}
                            required={question.required}
                            autoFocus={question.id === firstErrorId}
                          />
                        )}
                      </label>
                    )}
                    {error ? (
                      <p className="field-error" id={errorId}>
                        <Icon name="alert" />
                        <span>{error}</span>
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ol>

            <div className="public-submit-row">
              <button className="btn btn-primary public-submit" type="submit">
                Send response
                <Icon name="arrow-right" />
              </button>
              <p className="public-submit-note">
                Your answers go straight to the person who shared this form.
              </p>
            </div>
          </form>
        )}

        <footer className="public-foot">
          <span>Tally</span>
          <span className="public-foot-dot" aria-hidden="true" />
          <span>One page for every question.</span>
        </footer>
      </div>
    </main>
  );
}
