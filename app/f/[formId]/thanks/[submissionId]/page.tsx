import { notFound } from "next/navigation";
import { Wordmark } from "@/components/wordmark";
import { ThankYouBlocks } from "@/components/thank-you";
import { readSubmission } from "@/lib/service";

export const dynamic = "force-dynamic";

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
    <main className="page">
      <div className="sheet">
        <Wordmark />
        <p className="document-kicker">Thank-you page</p>
        <h1>{form.title}</h1>
        <div className="thanks thanks-page">
          <ThankYouBlocks blocks={form.thankYou} answers={answers} />
        </div>
      </div>
    </main>
  );
}
