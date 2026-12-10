import { NextResponse } from "next/server";
import { currentAccount, removeThankYouPage } from "@/lib/service";
import { redirectTo } from "@/lib/session";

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
      redirectTo(request, `/forms/${formId}`, "?refused=thank-you"),
      303,
    );
  }
  return NextResponse.redirect(redirectTo(request, `/forms/${formId}`), 303);
}
