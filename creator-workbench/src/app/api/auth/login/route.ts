import { NextRequest, NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  computeAuthToken,
  getWorkbenchPassword,
} from "@/lib/auth";

export async function POST(request: NextRequest) {
  const expectedPassword = getWorkbenchPassword();
  if (!expectedPassword) {
    return NextResponse.json({ ok: true });
  }

  const body = await request.json().catch(() => ({}));
  const password = typeof body.password === "string" ? body.password.trim() : "";

  if (!password || password !== expectedPassword) {
    return NextResponse.json(
      { ok: false, error: "密码错误，请重试" },
      { status: 401 }
    );
  }

  const token = await computeAuthToken(expectedPassword);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
