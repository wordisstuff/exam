import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { setAuthCookies } from "@/lib/auth-cookies";
import { platformDataMode } from "@/lib/platform-env";
import { displayNameFromUser, verifyEmailOtp } from "@/lib/supabase-auth-rest";
import { normalizedAuthEmail, normalizedAuthCode } from "@/lib/auth-input";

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
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to verify sign-in code." },
      { status: 400 },
    );
  }
}
