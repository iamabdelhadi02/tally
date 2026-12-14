import { NextResponse } from "next/server";
import { addOption, currentAccount } from "@/lib/service";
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
  if (!addOption(formId, questionId)) {
    return NextResponse.redirect(
      refusedTo(request, `/forms/${formId}`, "question", `question-${questionId}`),
      303,
    );
  }
  return NextResponse.redirect(savedTo(request, `/forms/${formId}`, `question-${questionId}`), 303);
}
