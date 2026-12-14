import { NextResponse } from "next/server";
import { addThankYouBreak, currentAccount } from "@/lib/service";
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
  const added = addThankYouBreak(formId);
  if (!added) {
    return NextResponse.redirect(
      refusedTo(request, `/forms/${formId}`, "thank-you", "thank-you"),
      303,
    );
  }
  return NextResponse.redirect(savedTo(request, `/forms/${formId}`, "thank-you"), 303);
}
