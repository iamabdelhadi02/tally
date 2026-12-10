import { NextResponse } from "next/server";
import { redirectTo, sessionCookie } from "@/lib/session";

export async function POST(request: Request) {
  const response = NextResponse.redirect(redirectTo(request, "/"), 303);
  response.cookies.set(sessionCookie.name, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
