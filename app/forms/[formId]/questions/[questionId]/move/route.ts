import { NextResponse } from "next/server";
import { currentAccount, moveQuestion } from "@/lib/service";
import { redirectTo, savedTo } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ formId: string; questionId: string }> },
) {
  if (!(await currentAccount())) {
    return NextResponse.redirect(redirectTo(request, "/"), 303);
  }
  const { formId, questionId } = await params;
  const formData = await request.formData();
  const direction = String(formData.get("direction") ?? "");
  if (direction === "earlier" || direction === "later") {
    moveQuestion(formId, questionId, direction);
  }
  return NextResponse.redirect(savedTo(request, `/forms/${formId}`, `question-${questionId}`), 303);
}
