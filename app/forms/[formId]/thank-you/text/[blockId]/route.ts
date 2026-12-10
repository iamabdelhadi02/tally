import { NextResponse } from "next/server";
import { currentAccount, updateThankYouText } from "@/lib/service";
import { redirectTo } from "@/lib/session";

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
      redirectTo(request, `/forms/${formId}`, "?refused=thank-you-text"),
      303,
    );
  }
  return NextResponse.redirect(redirectTo(request, `/forms/${formId}`), 303);
}
