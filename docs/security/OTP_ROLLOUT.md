# OTP and free-preview rollout — safe activation checklist

Status: staged in `feature/learning-mode-v2`; not activated for Production. Do not treat code presence as live protection.

## What is already staged
- Email OTP input normalization, bounded validation and generic public errors.
- Server-side request and verify quotas using an atomic Postgres RPC; identities are HMAC-SHA256 hashes, never plaintext email/IP.
- Cloudflare Turnstile widget in email sign-in **only when** `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is present. Tokens forwarded as `gotrue_meta_security.captcha_token` to Supabase Auth.
- `FREE_COMMUNITY_ACCESS_ENABLED` permits study without entitlements **only** on the PR's specific Vercel Preview branch. Stripe checkout rejects requests in that mode. Paid history remains.
- Tests for validation, hashing, preview flag isolation and CAPTCHA envelope.

## Required before enabling Preview protections
1. Confirm the correct `mn-qb-exam` project, current Auth email provider, custom SMTP and **actual SMS provider status**. Repository routes only implement email OTP. Never assume previously configured Twilio is part of this app.
2. In Supabase Auth Bot & Abuse Protection, configure Cloudflare Turnstile with the **secret** from a widget whose hostnames include the Preview domain and eventual public domain. This is a provider-side action. The site key alone does NOT verify CAPTCHA. Protect provider direct Auth access too: a public Supabase URL and anon key could otherwise bypass the Next.js route.
3. Add `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (public site key, Preview only) to Vercel. Leave all private CAPTCHA secrets **only** in Supabase Auth.
4. Review and then apply [otp-rate-limits-staged.sql](otp-rate-limits-staged.sql) only to `mn-qb-exam`. Verify service-role-only RPC privileges, no user-data changes, atomic quota behavior and a cleanup policy. It has not been applied.
5. In Preview environment only, configure `AUTH_RATE_LIMIT_SECRET` (a unique random string of 32+ bytes; **do not post it to chat**) and `AUTH_OTP_RATE_LIMIT_ENABLED=true`. Missing secret, database or RPC intentionally rejects OTP requests when enabled.
6. Set `AUTH_CAPTCHA_REQUIRED=true` only after Supabase Auth CAPTCHA is actually enabled and the frontend has the matching site key. The API's nonempty-token check alone is NOT a CAPTCHA validation.
7. Set `FREE_COMMUNITY_ACCESS_ENABLED=true` in that exact PR Preview to test all study modes without activating Stripe. No Production changes.
8. Test from a real browser with a dedicated account and one controlled email OTP. Validate 429 behavior with stubbed mail delivery; avoid actual mass sends. Verify an invalid CAPTCHA token is rejected **by Supabase** and direct Supabase Auth calls cannot bypass CAPTCHA.
9. Check `Authentication > Rate Limits`, email delivery/SMTP and any IP-forwarding behavior. Server-proxied OTP requests may look like the Vercel server IP to Supabase unless forwarded-IP support is explicitly configured with supported key types. Our Postgres limit adds a layer but is not a replacement for provider limits.
10. If SMS is actually enabled, enable provider country/geo limits, anti-pumping filters and spend thresholds before exposing a phone login form. Never use Minnesota area code as proof of residence.

## Current security limits
- OTP quota is **feature-gated off by default**, including on Production.
- Turnstile requires both actual provider configuration and the site key.
- Existing Supabase Auth rate limits still apply whether our optional limiter is enabled or not.
- A determined attacker could call Auth directly, so Supabase-side bot protection is mandatory.
- The SQL script is a staging artifact, not a recorded migration; after validation, generate a migration through the Supabase CLI rather than inventing migration history.
- Confirm no credentials or individual verification codes are committed or published.

## Verification
Check `npm test`, `npm run lint`, `npm run build`, GitHub CI and Vercel Preview; then authenticated E2E, role isolation, error handling and mobile. Recheck all before allowing a Production rollout.
