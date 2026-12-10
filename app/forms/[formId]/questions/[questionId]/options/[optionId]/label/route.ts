import { NextResponse } from "next/server";
import { currentAccount, updateOptionLabel } from "@/lib/service";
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
  const formData = await request.formData();
  const saved = updateOptionLabel(
    formId,
    questionId,
    optionId,
    String(formData.get("label") ?? ""),
  );
  if (!saved) {
    return NextResponse.redirect(
      redirectTo(request, `/forms/${formId}`, "?refused=option-label"),
      303,
    );
  }
  return NextResponse.redirect(redirectTo(request, `/forms/${formId}`), 303);
}
