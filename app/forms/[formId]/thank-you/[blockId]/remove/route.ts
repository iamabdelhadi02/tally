import { NextResponse } from "next/server";
import { currentAccount, removeThankYouBlock } from "@/lib/service";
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
  removeThankYouBlock(formId, blockId);
  return NextResponse.redirect(redirectTo(request, `/forms/${formId}`), 303);
}
