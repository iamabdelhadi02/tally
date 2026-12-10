import { NextResponse } from "next/server";
import { currentAccount, removeOption } from "@/lib/service";
import { redirectTo } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ formId: string; questionId: string; optionId: string }> },
) {
  if (!(await currentAccount())) {
    return NextResponse.redirect(redirectTo(request, "/"), 303);
  }
  const { formId, questionId, optionId } = await params;
  if (!removeOption(formId, questionId, optionId)) {
    return NextResponse.redirect(
      redirectTo(request, `/forms/${formId}`, "?refused=min-options"),
      303,
    );
  }
  return NextResponse.redirect(redirectTo(request, `/forms/${formId}`), 303);
}
