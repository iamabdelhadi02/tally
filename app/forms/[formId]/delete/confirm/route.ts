import { NextResponse } from "next/server";
import { currentAccount, deleteForm } from "@/lib/service";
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
  deleteForm(formId);
  return NextResponse.redirect(redirectTo(request, "/forms"), 303);
}
