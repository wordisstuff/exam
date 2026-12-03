import assert from "node:assert/strict";
import test from "node:test";
import { displayNameFromUser, requestEmailOtp } from "../lib/supabase-auth-rest.ts";

test("displayNameFromUser prefers explicit display metadata", () => {
  assert.equal(
    displayNameFromUser({
      id: "u1",
      email: "henry@example.com",
      user_metadata: { display_name: "Henry" },
    }),
    "Henry",
  );
});

test("displayNameFromUser falls back to the email local part", () => {
  assert.equal(
    displayNameFromUser({ id: "u1", email: "henry@example.com", user_metadata: {} }),
    "henry",
  );
});

test("requestEmailOtp sends CAPTCHA metadata only when provided", async () => {
  const originalFetch = globalThis.fetch;
  const oldUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const oldKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const sent: Array<Record<string, unknown>> = [];
  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "public-test-key";
    globalThis.fetch = async (_input, options) => {
      sent.push(JSON.parse(String(options?.body)) as Record<string, unknown>);
      return new Response("{}", { status: 200 });
    };
    await requestEmailOtp("student@example.com", "captcha-test-token");
    await requestEmailOtp("student@example.com");
    assert.deepEqual(sent[0].gotrue_meta_security, { captcha_token: "captcha-test-token" });
    assert.equal(sent[1].gotrue_meta_security, undefined);
    assert.equal(sent[0].create_user, true);
  } finally {
    globalThis.fetch = originalFetch;
    if (oldUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = oldUrl;
    if (oldKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = oldKey;
  }
});
