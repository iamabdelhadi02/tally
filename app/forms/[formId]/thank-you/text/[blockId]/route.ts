import { NextResponse } from "next/server";
import { currentAccount, updateThankYouText } from "@/lib/service";
import { refusedTo, redirectTo, savedTo } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ formId: string; blockId: string }> },
) {
  if (!(await currentAccount())) {
    return NextResponse.redirect(redirectTo(request, "/"), 303);
  }

  const { formId, blockId } = await params;
  const formData = await request.formData();
  const saved = updateThankYouText(formId, blockId, String(formData.get("text") ?? ""));
  if (!saved) {
    return NextResponse.redirect(
      refusedTo(request, `/forms/${formId}`, "thank-you-text", "thank-you"),
      303,
    );
  }
  return NextResponse.redirect(savedTo(request, `/forms/${formId}`, "thank-you"), 303);
}
