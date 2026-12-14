import { NextResponse } from "next/server";
import { currentAccount, updateFormTitle } from "@/lib/service";
import { redirectTo, savedTo } from "@/lib/session";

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
  const saved = updateFormTitle(formId, String(formData.get("title") ?? ""));
  if (!saved) {
    return NextResponse.redirect(
      redirectTo(request, `/forms/${formId}`, "?refused=title"),
      303,
    );
  }
  return NextResponse.redirect(savedTo(request, `/forms/${formId}`), 303);
}
