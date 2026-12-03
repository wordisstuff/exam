import { NextResponse } from "next/server";
import { platformDataMode } from "@/lib/platform-env";
import { requestEmailOtp } from "@/lib/supabase-auth-rest";
import { normalizedAuthEmail } from "@/lib/auth-input";
import { consumeOtpQuota } from "@/lib/auth-otp-limit";

export async function POST(request: Request) {
  if (platformDataMode() !== "supabase") {
    return NextResponse.json({ error: "Server auth is not enabled." }, { status: 409 });
  }

  const body = await request.json().catch(() => null) as { email?: unknown; captchaToken?: unknown } | null;
  const email = normalizedAuthEmail(body?.email);
  if (!email) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const captchaToken = typeof body?.captchaToken === "string" && body.captchaToken.length <= 4096
    ? body.captchaToken
    : undefined;
  if (process.env.AUTH_CAPTCHA_REQUIRED === "true" && (!captchaToken || captchaToken.length < 20)) {
    return NextResponse.json({ error: "Complete the human verification first." }, { status: 400 });
  }

  try {
    const permitted = await consumeOtpQuota("request", email, request);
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
    await requestEmailOtp(email, captchaToken);
    return NextResponse.json({ ok: true });
  } catch (error) {
    // Do not expose provider details that may reveal account existence.
    void error;
    return NextResponse.json(
      { error: "Unable to send a verification code right now. Please try again later." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
