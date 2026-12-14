import { NextResponse } from "next/server";
import { currentAccount, removeQuestion } from "@/lib/service";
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
  removeQuestion(formId, questionId);
  return NextResponse.redirect(savedTo(request, `/forms/${formId}`, "questions"), 303);
}
