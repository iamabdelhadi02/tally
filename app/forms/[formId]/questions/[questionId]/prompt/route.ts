import { NextResponse } from "next/server";
import { currentAccount, updateQuestionPrompt } from "@/lib/service";
import { refusedTo, redirectTo, savedTo } from "@/lib/session";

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
  const saved = updateQuestionPrompt(formId, questionId, String(formData.get("prompt") ?? ""));
  if (!saved) {
    return NextResponse.redirect(
      refusedTo(request, `/forms/${formId}`, "prompt", `question-${questionId}`),
      303,
    );
  }
  return NextResponse.redirect(savedTo(request, `/forms/${formId}`, `question-${questionId}`), 303);
}
