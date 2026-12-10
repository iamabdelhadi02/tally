import { notFound } from "next/navigation";
import { Wordmark } from "@/components/wordmark";
import {
  readForm,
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

export default async function PublicFormPage({
  params,
  searchParams,
}: {
  params: Promise<{ formId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { formId } = await params;
  const form = readForm(formId);
  if (!form) notFound();

  const query = await searchParams;
  const { refused } = query;
  const refusals = new Map<string, SubmissionRefusalReason>();
  const typedValue = (questionId: string) => {
    const raw = query[questionId];
    const value = Array.isArray(raw) ? raw[0] : raw;
    return value ?? "";
  };
  for (const entry of Array.isArray(refused) ? refused : refused ? [refused] : []) {
    const dot = entry.lastIndexOf(".");
    if (dot <= 0) continue;
    const reason = entry.slice(dot + 1) as SubmissionRefusalReason;
    if (reason in refusalText) refusals.set(entry.slice(0, dot), reason);
  }

  return (
    <main className="page">
      <div className="sheet">
        <Wordmark />
        <p className="document-kicker">Form</p>
        <h1>{form.title}</h1>
        {refusals.size > 0 ? (
          <p className="alert public-alert" role="alert">
            This Submission was not sent. Please fix the answers marked below.
          </p>
        ) : null}
        {form.questions.length === 0 ? (
          <>
            <p className="alert public-alert" role="alert">
              {refusalText.no_questions}
            </p>
            <div className="thanks" aria-label="No questions">
              <p className="thanks-line">This form has no questions yet.</p>
            </div>
          </>
        ) : (
          <form
            className="surface public-form"
            method="post"
            action={`/f/${form.id}/submit`}
            noValidate
          >
            {form.questions.map((question) => {
              const error = refusalFor(question, refusals);
              return (
                <div className="public-question" key={question.id}>
                  {question.kind === "single_choice" ? (
                    <fieldset className="choice-fieldset">
                      <legend>
                        {question.prompt}
                        {question.required ? (
                          <span className="required-mark"> Required</span>
                        ) : null}
                      </legend>
                      <div className="choice-list">
                        {question.options.map((option) => (
                          <label className="choice-card" key={option.id}>
                            <input
                              type="radio"
                              name={question.id}
                              value={option.id}
                              defaultChecked={
                                typedValue(question.id) === option.id ||
                                typedValue(question.id) === option.label
                              }
                            />
                            {option.label}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  ) : (
                    <label>
                      <span>
                        {question.prompt}
                        {question.required ? <span className="required-mark"> Required</span> : null}
                      </span>
                      {question.kind === "long_text" ? (
                        <textarea
                          className="field field-long"
                          name={question.id}
                          rows={4}
                          defaultValue={typedValue(question.id)}
                        />
                      ) : (
                        <input
                          className="field"
                          name={question.id}
                          type={question.kind === "email" ? "email" : "text"}
                          autoComplete="off"
                          defaultValue={typedValue(question.id)}
                        />
                      )}
                    </label>
                  )}
                  {error ? <p className="field-error">{error}</p> : null}
                </div>
              );
            })}
            <button className="btn" type="submit">
              Send Submission
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
