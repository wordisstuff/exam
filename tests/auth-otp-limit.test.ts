import assert from "node:assert/strict";
import test from "node:test";
import { consumeOtpQuota, otpQuota, trustedOtpClientIp } from "../lib/auth-otp-limit.ts";

const secret = "security-test-key-at-least-thirty-two-characters-long";

test("quota hashes all identities and maintains request/verify isolation", () => {
  const send = otpQuota("request", "user@example.com", "192.0.2.4", secret);
  const check = otpQuota("verify", "user@example.com", "192.0.2.4", secret);
  assert.deepEqual(send.limits, [300, 3, 10, 20]);
  assert.deepEqual(send.windows, [86400, 900, 86400, 3600]);
  assert.deepEqual(check.limits, [3000, 10, 60]);
  assert.equal(send.keys.length, 4);
  assert.ok(send.keys.every(key => /^[a-f0-9]{64}$/.test(key)));
  assert.equal(send.keys.some(key => key.includes("user@example.com") || key.includes("192.0.2.4")), false);
  assert.equal(send.keys[1], otpQuota("request", "user@example.com", "192.0.2.4", secret).keys[1]);
  assert.notEqual(send.keys[1], check.keys[1]);
  assert.notEqual(send.keys[1], otpQuota("request", "other@example.com", null, secret).keys[1]);
  assert.equal(otpQuota("request", "user@example.com", null, secret).keys.length, 3);
  assert.throws(() => otpQuota("request", "user@example.com", null, "short"), /32 bytes/);
});

test("IP header is not trusted outside the known Vercel proxy", () => {
  const headers = new Headers({ "x-real-ip": "203.0.113.3", "x-forwarded-for": "198.51.100.1, 203.0.113.2" });
  assert.equal(trustedOtpClientIp(headers, {}), null);
  assert.equal(trustedOtpClientIp(headers, { VERCEL: "1" }), "203.0.113.3");
  const fallback = new Headers({ "x-forwarded-for": "198.51.100.1, 203.0.113.2" });
  assert.equal(trustedOtpClientIp(fallback, { VERCEL: "1" }), "198.51.100.1");
  assert.equal(trustedOtpClientIp(new Headers({ "x-real-ip": "unknown" }), { VERCEL: "1" }), null);
});

test("quota remains backward compatible when flag is not enabled", async () => {
  const before = process.env.AUTH_OTP_RATE_LIMIT_ENABLED;
  try {
    delete process.env.AUTH_OTP_RATE_LIMIT_ENABLED;
    assert.equal(await consumeOtpQuota("request", "user@example.com", new Request("https://example.com")), true);
  } finally {
    if (before === undefined) delete process.env.AUTH_OTP_RATE_LIMIT_ENABLED;
    else process.env.AUTH_OTP_RATE_LIMIT_ENABLED = before;
  }
});

test("enabled quota fails closed when mandatory secret is absent", async () => {
  const enabled = process.env.AUTH_OTP_RATE_LIMIT_ENABLED;
  const oldSecret = process.env.AUTH_RATE_LIMIT_SECRET;
  try {
    process.env.AUTH_OTP_RATE_LIMIT_ENABLED = "true";
    delete process.env.AUTH_RATE_LIMIT_SECRET;
    await assert.rejects(consumeOtpQuota("request", "user@example.com", new Request("https://example.com")), /32 bytes/);
  } finally {
    if (enabled === undefined) delete process.env.AUTH_OTP_RATE_LIMIT_ENABLED;
    else process.env.AUTH_OTP_RATE_LIMIT_ENABLED = enabled;
    if (oldSecret === undefined) delete process.env.AUTH_RATE_LIMIT_SECRET;
    else process.env.AUTH_RATE_LIMIT_SECRET = oldSecret;
  }
});

test("enabled quota sends only hashed identities to service-role RPC", async () => {
  const prior = {
    enabled: process.env.AUTH_OTP_RATE_LIMIT_ENABLED,
    secret: process.env.AUTH_RATE_LIMIT_SECRET,
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anon: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    service: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };
  const originalFetch = globalThis.fetch;
  const calls: Array<{ uri: string; headers: Headers; body: Record<string, unknown> }> = [];
  try {
    process.env.AUTH_OTP_RATE_LIMIT_ENABLED = "true";
    process.env.AUTH_RATE_LIMIT_SECRET = secret;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-example";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-example";
    globalThis.fetch = async (input, init) => {
      calls.push({
        uri: String(input),
        headers: new Headers(init?.headers),
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
      });
      return new Response("true", { status: 200, headers: { "Content-Type": "application/json" } });
    };
    assert.equal(await consumeOtpQuota("request", "learner@example.com", new Request("https://example.com")), true);
    assert.equal(calls.length, 1);
    assert.match(calls[0].uri, /\/rest\/v1\/rpc\/consume_auth_otp_quota$/);
    assert.equal(calls[0].headers.get("authorization"), "Bearer service-example");
    assert.equal(JSON.stringify(calls[0].body).includes("learner@example.com"), false);
    assert.deepEqual(calls[0].body.p_limits, [300, 3, 10]);
    globalThis.fetch = async () => new Response("false", { status: 200, headers: { "Content-Type": "application/json" } });
    assert.equal(await consumeOtpQuota("request", "learner@example.com", new Request("https://example.com")), false);
    globalThis.fetch = async () => new Response('{"message":"offline"}', { status: 503 });
    await assert.rejects(consumeOtpQuota("request", "learner@example.com", new Request("https://example.com")), /store unavailable/);
  } finally {
    globalThis.fetch = originalFetch;
    const pairs = [
      ["AUTH_OTP_RATE_LIMIT_ENABLED", prior.enabled],
      ["AUTH_RATE_LIMIT_SECRET", prior.secret],
      ["NEXT_PUBLIC_SUPABASE_URL", prior.url],
      ["NEXT_PUBLIC_SUPABASE_ANON_KEY", prior.anon],
      ["SUPABASE_SERVICE_ROLE_KEY", prior.service],
    ] as const;
    for (const [name, value] of pairs) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
