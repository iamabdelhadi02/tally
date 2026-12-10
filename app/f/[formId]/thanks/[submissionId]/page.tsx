import { notFound } from "next/navigation";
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

  const answers = new Map(found.submission.answers.map((answer) => [answer.questionId, answer.value]));

  return (
    <main className="page">
      <div className="sheet">
        <p className="wordmark">Tally</p>
        <h1>{found.form.title}</h1>
        <div className="thanks thanks-page">
          <ThankYouBlocks blocks={found.form.thankYou} answers={answers} />
        </div>
      </div>
    </main>
  );
}
