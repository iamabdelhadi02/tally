import { NextResponse } from "next/server";
import { authenticate } from "@/lib/service";
import { createSession, redirectTo, sessionCookie } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const formData = await request.formData();
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const account = authenticate(email, password);

  if (!account) {
    return NextResponse.redirect(redirectTo(request, "/", "?refused=password"), 303);
  }

  const destination = redirectTo(request, "/forms");
  const response = NextResponse.redirect(destination, 303);
  response.cookies.set(sessionCookie.name, createSession(account.id), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: destination.protocol === "https:",
    maxAge: sessionCookie.maxAge,
  });
  return response;
}
