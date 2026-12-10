import { NextResponse } from "next/server";
import { currentAccount, updateQuestionPrompt } from "@/lib/service";
import { redirectTo } from "@/lib/session";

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
      redirectTo(request, `/forms/${formId}`, "?refused=prompt"),
      303,
    );
  }
  return NextResponse.redirect(redirectTo(request, `/forms/${formId}`), 303);
}
