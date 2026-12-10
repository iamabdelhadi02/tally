import { NextResponse } from "next/server";
import { addOption, currentAccount } from "@/lib/service";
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
  if (!addOption(formId, questionId)) {
    return NextResponse.redirect(
      redirectTo(request, `/forms/${formId}`, "?refused=question"),
      303,
    );
  }
  return NextResponse.redirect(redirectTo(request, `/forms/${formId}`), 303);
}
