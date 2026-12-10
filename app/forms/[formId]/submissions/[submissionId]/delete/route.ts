import { NextResponse } from "next/server";
import { currentAccount, deleteSubmission } from "@/lib/service";
import { redirectTo } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ formId: string; submissionId: string }> },
) {
  if (!(await currentAccount())) {
    return NextResponse.redirect(redirectTo(request, "/"), 303);
  }

  const { formId, submissionId } = await params;
  deleteSubmission(formId, submissionId);
  return NextResponse.redirect(redirectTo(request, `/forms/${formId}`), 303);
}
