import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icon";
import { ThankYouBlocks } from "@/components/thank-you";
import { Wordmark } from "@/components/wordmark";
import { readSubmission } from "@/lib/service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Thank you",
  robots: { index: false, follow: false },
};

export default async function ThankYouPage({
  params,
}: {
  params: Promise<{ formId: string; submissionId: string }>;
}) {
  const { formId, submissionId } = await params;
  const found = readSubmission(formId, submissionId);
  if (!found) notFound();
  const { form, submission } = found;

  const answers = new Map(submission.answers.map((answer) => [answer.questionId, answer.value]));

  return (
    <main className="public-page thanks-page">
      <div className="public-wrap public-wrap--thanks">
        <header className="public-top">
          <Wordmark />
          <span className="public-top-note">Response received</span>
        </header>

        <article className="thanks-document">
          <span className="thanks-seal" aria-hidden="true">
            <Icon name="check" />
          </span>
          <p className="thanks-kicker">Sent to the form owner</p>
          <h1 className="thanks-form-title">{form.title}</h1>
          <div className="thanks-copy">
            <ThankYouBlocks blocks={form.thankYou} answers={answers} />
          </div>
          <div className="thanks-end" aria-hidden="true">
            <span />
            <Icon name="check" />
            <span />
          </div>
          <p className="thanks-footnote">That’s everything. You can close this page.</p>
        </article>

        <footer className="public-foot">
          <span>Tally</span>
          <span className="public-foot-dot" aria-hidden="true" />
          <span>One page for every question.</span>
        </footer>
      </div>
    </main>
  );
}
