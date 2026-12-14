import { NextResponse } from "next/server";
import { currentAccount, setQuestionRequired } from "@/lib/service";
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
  setQuestionRequired(formId, questionId, String(formData.get("required") ?? "") === "true");
  return NextResponse.redirect(savedTo(request, `/forms/${formId}`, `question-${questionId}`), 303);
}
