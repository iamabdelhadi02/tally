import { NextResponse } from "next/server";
import { submitSubmission } from "@/lib/service";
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
    const search = outcome.refusals
      .map((refusal) => `refused=${encodeURIComponent(`${refusal.questionId}.${refusal.reason}`)}`)
      .join("&");
    return NextResponse.redirect(redirectTo(request, `/f/${formId}`, `?${search}`), 303);
  }

  return NextResponse.redirect(
    redirectTo(request, `/f/${formId}/thanks/${outcome.submissionId}`),
    303,
  );
}
