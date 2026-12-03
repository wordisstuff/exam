import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { serverSupabaseConfig } from "./platform-env.ts";

export type OtpOperation = "request" | "verify";
export type OtpQuota = { keys: string[]; limits: number[]; windows: number[] };

function hashIdentity(secret: string, identity: string): string {
  return createHmac("sha256", secret).update(identity).digest("hex");
}

/** Only use IP headers when Vercel is the known trusted reverse proxy. */
export function trustedOtpClientIp(
  headers: Headers,
  env: Record<string, string | undefined> = process.env,
): string | null {
  if (env.VERCEL !== "1") return null;
  const realIp = headers.get("x-real-ip")?.trim() ?? "";
  if (isIP(realIp)) return realIp;
  // Vercel documents rewriting X-Forwarded-For at its edge.
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  return isIP(forwarded) ? forwarded : null;
}

/** Hashes all identities before storage; never stores a raw email or IP. */
export function otpQuota(
  operation: OtpOperation,
  email: string,
  ip: string | null,
  secret: string,
): OtpQuota {
  if (Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("AUTH_RATE_LIMIT_SECRET must be at least 32 bytes.");
  }
  const specs: Array<[string, number, number]> =
    operation === "request"
      ? [
          ["request:all:day", 300, 86400],
          ["request:email:15min:" + email, 3, 900],
          ["request:email:day:" + email, 10, 86400],
          ...(ip ? [["request:ip:hour:" + ip, 20, 3600] as [string, number, number]] : []),
        ]
      : [
          ["verify:all:day", 3000, 86400],
          ["verify:email:15min:" + email, 10, 900],
          ...(ip ? [["verify:ip:hour:" + ip, 60, 3600] as [string, number, number]] : []),
        ];
  return {
    keys: specs.map(([identity]) => hashIdentity(secret, identity)),
    limits: specs.map(([, limit]) => limit),
    windows: specs.map(([, , seconds]) => seconds),
  };
}

/**
 * Optional until the isolated SQL deployment is reviewed.
 * With AUTH_OTP_RATE_LIMIT_ENABLED=true, any missing configuration or
 * unavailable storage throws. Routes must fail closed (503), not send OTP.
 */
export async function consumeOtpQuota(
  operation: OtpOperation,
  email: string,
  request: Request,
): Promise<boolean> {
  if (process.env.AUTH_OTP_RATE_LIMIT_ENABLED !== "true") return true;
  const secret = process.env.AUTH_RATE_LIMIT_SECRET ?? "";
  const quota = otpQuota(operation, email, trustedOtpClientIp(request.headers), secret);
  const { url, serviceRoleKey } = serverSupabaseConfig();
  const response = await fetch(url.replace(/\/$/, "") + "/rest/v1/rpc/consume_auth_otp_quota", {
    method: "POST",
    headers: {
      apikey: serviceRoleKey,
      Authorization: "Bearer " + serviceRoleKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      p_keys: quota.keys,
      p_limits: quota.limits,
      p_windows: quota.windows,
    }),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error("OTP quota store unavailable or not deployed.");
  }
  const value: unknown = await response.json();
  if (typeof value !== "boolean") throw new Error("Unexpected OTP quota response.");
  return value;
}
