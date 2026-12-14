import { NextResponse } from "next/server";
import { createForm, currentAccount } from "@/lib/service";
import { redirectTo } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!(await currentAccount())) {
    return NextResponse.redirect(redirectTo(request, "/"), 303);
  }

  const formData = await request.formData();
  const id = createForm(String(formData.get("title") ?? ""));
  if (!id) {
    return NextResponse.redirect(redirectTo(request, "/forms/new", "?refused=title"), 303);
  }
  return NextResponse.redirect(redirectTo(request, `/forms/${id}`, "?saved=created"), 303);
}
