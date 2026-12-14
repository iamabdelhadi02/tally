import { NextResponse } from "next/server";
import { addQuestion, currentAccount } from "@/lib/service";
import { refusedTo, redirectTo, savedTo } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ formId: string }> },
) {
  if (!(await currentAccount())) {
    return NextResponse.redirect(redirectTo(request, "/"), 303);
  }

  const { formId } = await params;
  const formData = await request.formData();
  const added = addQuestion(formId, String(formData.get("kind") ?? ""));
  if (!added) {
    return NextResponse.redirect(
      refusedTo(request, `/forms/${formId}`, "question", "questions"),
      303,
    );
  }
  return NextResponse.redirect(savedTo(request, `/forms/${formId}`, `question-${added}`), 303);
}
