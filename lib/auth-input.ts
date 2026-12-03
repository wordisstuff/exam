/** Shared validation for the existing email-OTP flow. No SMS/provider calls here. */
export const MAX_AUTH_EMAIL_LENGTH = 254;
export const MAX_AUTH_CODE_LENGTH = 8;

export function normalizedAuthEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (!email || email.length > MAX_AUTH_EMAIL_LENGTH || /[\r\n\0]/.test(email)) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function normalizedAuthCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const token = value.trim();
  return /^[0-9]{6,8}$/.test(token) ? token : null;
}

/** UI convenience only; server always validates the exact code. */
export function digitsFromOtpInput(value: string): string {
  return value.replace(/\D/g, "").slice(0, MAX_AUTH_CODE_LENGTH);
}
