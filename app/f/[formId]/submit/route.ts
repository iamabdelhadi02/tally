import { NextResponse } from "next/server";
import { saveSubmissionDraft, submitSubmission } from "@/lib/service";
import { redirectTo } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ formId: string }> }) {
  const { formId } = await params;
  const formData = await request.formData();

  const values = new Map<string, string[]>();
  for (const [name, value] of formData.entries()) {
    if (typeof value !== "string") continue;
    const list = values.get(name) ?? [];
    list.push(value);
    values.set(name, list);
  }

  const outcome = submitSubmission(formId, values);
  if (!outcome) {
    return NextResponse.redirect(redirectTo(request, "/"), 303);
  }
  if (!outcome.ok) {
    // Keep the typed answers for this one page load, but only an opaque
    // draft token travels in the address.
    const typed: Record<string, string> = {};
    for (const [name, value] of formData.entries()) {
      if (typeof value === "string" && value !== "" && !Object.hasOwn(typed, name)) {
        typed[name] = value;
      }
    }
    const draftId = saveSubmissionDraft(formId, { values: typed, refusals: outcome.refusals });
    const destination = draftId
      ? redirectTo(request, `/f/${formId}`, `?refused=${draftId}`)
      : redirectTo(request, `/f/${formId}`);
    return NextResponse.redirect(destination, 303);
  }

  return NextResponse.redirect(
    redirectTo(request, `/f/${formId}/thanks/${outcome.submissionId}`),
    303,
  );
}
