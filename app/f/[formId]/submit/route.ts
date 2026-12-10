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
    // Carry the typed answers back so a refusal does not make the
    // Respondent retype everything. Values ride in the query string and
    // are dropped if they would make the address unwieldy.
    const search = new URLSearchParams();
    for (const refusal of outcome.refusals) {
      search.append("refused", `${refusal.questionId}.${refusal.reason}`);
    }
    for (const [name, value] of formData.entries()) {
      if (typeof value === "string" && value !== "") search.append(name, value);
    }
    const query = search.toString().length > 6000
      ? outcome.refusals
          .map((refusal) => `refused=${encodeURIComponent(`${refusal.questionId}.${refusal.reason}`)}`)
          .join("&")
      : search.toString();
    return NextResponse.redirect(redirectTo(request, `/f/${formId}`, `?${query}`), 303);
  }

  return NextResponse.redirect(
    redirectTo(request, `/f/${formId}/thanks/${outcome.submissionId}`),
    303,
  );
}
