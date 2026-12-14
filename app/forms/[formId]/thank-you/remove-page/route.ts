import { NextResponse } from "next/server";
import { currentAccount, removeThankYouPage } from "@/lib/service";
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
  const removed = removeThankYouPage(formId);
  if (!removed) {
    return NextResponse.redirect(
      refusedTo(request, `/forms/${formId}`, "thank-you", "thank-you"),
      303,
    );
  }
  return NextResponse.redirect(savedTo(request, `/forms/${formId}`, "thank-you"), 303);
}
