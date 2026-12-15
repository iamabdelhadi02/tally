import { NextResponse } from "next/server";
import { acceptSubmission } from "@/lib/service";
import { redirectTo } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ formId: string }> }) {
  const { formId } = await params;
  const formData = await request.formData();

  // The entries are parsed once, inside submission acceptance: it builds
  // both the value lists and, on refusal, the draft of typed answers.
  const outcome = acceptSubmission(formId, formData.entries());
  if (!outcome) {
    return NextResponse.redirect(redirectTo(request, "/"), 303);
  }
  if (!outcome.ok) {
    // Only the opaque draft token travels in the address.
    const destination = outcome.draftId
      ? redirectTo(request, `/f/${formId}`, `?refused=${outcome.draftId}`)
      : redirectTo(request, `/f/${formId}`);
    return NextResponse.redirect(destination, 303);
  }

  return NextResponse.redirect(
    redirectTo(request, `/f/${formId}/thanks/${outcome.submissionId}`),
    303,
  );
}
