import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { setAuthCookies } from "@/lib/auth-cookies";
import { platformDataMode } from "@/lib/platform-env";
import { displayNameFromUser, verifyEmailOtp } from "@/lib/supabase-auth-rest";
import { normalizedAuthEmail, normalizedAuthCode } from "@/lib/auth-input";
import { consumeOtpQuota } from "@/lib/auth-otp-limit";

export async function POST(request: Request) {
  if (platformDataMode() !== "supabase") {
    return NextResponse.json({ error: "Server auth is not enabled." }, { status: 409 });
  }

  const body = await request.json().catch(() => null) as { email?: unknown; token?: unknown } | null;
  const email = normalizedAuthEmail(body?.email);
  const token = normalizedAuthCode(body?.token);
  if (!email || !token) {
    return NextResponse.json({ error: "Enter a valid email and verification code." }, { status: 400 });
  }

  try {
    const permitted = await consumeOtpQuota("verify", email, request);
    if (!permitted) {
      return NextResponse.json({ error: "Too many attempts. Please try again later." }, {
        status: 429,
        headers: { "Retry-After": "60", "Cache-Control": "no-store" },
      });
    }
  } catch {
    return NextResponse.json({ error: "Verification service is temporarily unavailable." }, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }

  try {
    const session = await verifyEmailOtp(email, token);
    const store = await cookies();
    setAuthCookies(store, session);
    return NextResponse.json({
      ok: true,
      user: {
        id: session.user.id,
        email: session.user.email ?? null,
        displayName: displayNameFromUser(session.user),
      },
    });
  } catch (error) {
    // Do not leak provider verification details to unauthenticated callers.
    void error;
    return NextResponse.json(
      { error: "Invalid or expired verification code." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
}
