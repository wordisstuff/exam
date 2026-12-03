# Minnesota QB Exam Prep — code, authentication, bank and launch audit
**Date:** 2026-12-02. **Scope:** `wordisstuff/exam`, draft PR #13 (`feature/learning-mode-v2`), read-only `mn-qb-exam` Supabase review. **Not** a penetration test, live SMS/email delivery test, or a full independent source verification of all 2,134 questions.

## Current verified platform state
- GitHub PR #13 is **draft**, not merged to `main`; latest inspected GitHub CI run for its branch (commit `26a9ee4`) completed successfully on 2026-11-05. Historical CI success is not a newly executed test run.
- Correct Supabase project `erwgnlrasmrfxwbtcuua` is now **ACTIVE_HEALTHY**, PostgreSQL 17.11.0.002.
- Existing public tables: profiles, entitlements, questions, question_answers, question_keys, question_translations, study_sessions, session_answers, demo_questions and learning_cycles. All report RLS enabled.
- Actual read-only SQL aggregate: **1 auth user, 1 profile, 6 study sessions, 1 learning cycle, 0 entitlements**. The provider's approximate `list_tables` row estimates returned zeros; the SQL COUNT is the authoritative count here. No personal data or secrets were retrieved.
- Bank is TypeScript-backed, not uploaded into the currently empty `public.questions` table. `docs/intake-to-2000-report.md` and `docs/ci-legacy-intake-repair.md` report **2,134 records** (2,000 intake + 134 earlier) and **1,607 Full Exam eligible** after the legacy localization repair. The `tests/intake-to-2000.test.ts` enforces all 2,000 intake IDs and 276 last-batch eligible records. Counts are documented and test-backed, but no new execution of the complete bank validator was performed in this audit. Structural eligibility is not independent technical-code accuracy certification.

## P0 — blockers before public launch
1. **Email OTP endpoint lacks application-layer anti-abuse controls.** `app/api/auth/request-otp/route.ts` checks email syntax then calls Supabase Auth. No application CAPTCHA, per-IP/per-address distributed rate limit or explicit resend cooldown is visible. Provider-side rate limiting/configuration was NOT accessible for inspection; do not assume it is absent. No live codes were sent.
2. **Requested SMS sign-in is not implemented in inspected repository routes.** `app/sign-in/page.tsx` accepts only an email; `app/api/auth/request-otp`, `verify-otp` and `lib/supabase-auth-rest.ts` use email OTP. `requestEmailOtp` sends `create_user: true`, so requesting an email code may create a new account. No separate sign-up/name/phone flow is present in these routes. The status of SMS/Twilio configurations in any OTHER app or provider is unverified. Never remove an existing external integration without inspection. Before any SMS rollout, separately validate Twilio Verify/Supabase phone Auth, geo-permissions, spend caps, risk checks, rate limits, phone normalization, anti-enumeration, and routing.
3. **Paywall remains wired throughout learning.** `app/api/study-sessions/route.ts` requires paid access; `app/api/learning/route.ts` requires paid access or a temporary PR Preview bypass; dashboard sends unpaid users to pricing; `app/api/billing/checkout/route.ts` can still create Stripe checkout if configured. `lib/access-control.ts` has an entitlement-enforcement feature flag, but simply switching it off is not a complete free-launch plan. Remove buying pathways safely in a staged release, preserve historical Stripe/payment data, block accidental real checkout, and test every route.
4. **Learning V2 is deliberately non-Production.** `lib/learning-feature.ts` rejects Production regardless of the feature flag. This needs controlled, reviewed rollout code with test coverage; do not silently force-enable it.
5. **Finish the real authenticated E2E/browser/iPhone validation** for 110 questions, 10 checkpoints, owner isolation, reconnect/resume, progress and history before public rollout.

## P1 — concrete bugs and architecture shortcomings
6. **Email code input sanitization typo:** `app/sign-in/page.tsx` calls `event.target.value.replace(/D/g, "")`. This matches capital letter D, not non-digit characters (`/\\D/g`). Backend validates 6–8 numeric digits, so pasted text with spaces/dashes produces a preventable failure.
7. **No account-existence distinction:** `requestEmailOtp` uses `create_user: true` for sign-in. For the founder's desired existing-user sign-in vs new-user registration, design the UX with privacy-safe generic messages; don't introduce user-enumeration endpoints.
8. **Single Learning cycle per user:** `learning_cycles` has a unique user index; `app/api/learning/route.ts` creates only if no record exists. Repeated `start` does not make a second cycle when one is present. Define archival/history and repeat-cycle lifecycle before public launch.
9. **Full Exam completion may not be atomic.** `app/api/study-sessions/[id]/finish/route.ts` writes batch answers and completes the session in separate calls. Test partial failure, duplicate/concurrent finish and answer writes, and deadline auto-finalization; `answers` rejects late input, but no background automatic finishing was established in inspected code.
10. **Client-reported timings in legacy study answer route** (`questionTimeSeconds`, `bookSearchSeconds`) are accepted from POST, thus not authoritative independent measurements. Learning V2 derives active time on server; label any self-report analytics transparently.
11. **Marketing/README mismatch:** `README.md` still describes 49 questions and offline-only desktop study. Update to current TypeScript question bank, Supabase, PR status, safety disclosures, free access and founder/community mission. Historical `PRODUCT_FEATURE_CONTRACT.md` describes paid mode; `PRODUCT_BLUEPRINT_V2.md` is Learning V2 design; write an explicit `FREE_COMMUNITY_LAUNCH_CONTRACT.md` rather than silently erasing old requirements.
12. **Accessibility/localization remain unverified** with actual iPhone and signed-in browser sessions. Spanish interface text is not necessarily Spanish question translation; do not promise complete ES question content.

## Database security advisory findings (read-only)
- Supabase security advisors warn about **two public-executable SECURITY DEFINER functions**: `public.handle_new_user_profile()` (trigger function) and `public.rls_auto_enable()` (event trigger function). SQL confirms `anon` and `authenticated` have EXECUTE privileges. This is an unnecessary-exposure / least-privilege review item, **not evidence of proven direct exploitation**; assess dependent triggers before revoking.
  - Reference: https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable
  - https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable
- Six tables have RLS enabled with no policy. This may be **intentional denial of client access**, especially service-only answer keys and learning cycles; do NOT add broad public policies to silence the advisory.
- Supabase advises leaked-password protection is disabled; relevance is lower for the current passwordless email-OTP-only flow.
- Performance advisor reports duplicate indexes on `session_answers`; maintenance candidate, not a release blocker.
- Authorization/session security still needs deeper negative tests. Never expose service-role keys in client code.

## Existing modes / intended launch
- Full Exam: server chooses 110 eligible unique questions, 330-minute limit, deferred grading until finishing.
- Legacy Learning: full-exam session with immediate feedback; V2 is isolated in PR #13.
- Learning V2: dedicated 110-question cycle, 10 checkpoints of 11 with server-gated review, paused review and active timers, draft autosave and topic metrics; launch pending UI and production readiness.
- Code Book Practice: 20-question default, explicit book search behavior and stats.
- Public Demo: ten selected questions, two code-book examples, server checks.
- QB active; QC and QR planned only.
- User's UPDATED purpose: independent personal **free Minnesota QB community education**, separate from Moliora LLC, with factual About Founder/Project. Do not enable donations or claim nonprofit/tax-deductible status before separate review.

## Next change sequence — isolated Preview branch/PR
A. Add measured, distributed OTP abuse protection plus provider-level constraints (never issue live SMS during tests without permission). Correct code-field typo, design safe sign-in/sign-up distinction with no account enumeration.
B. Stage full free-access plan across API+UI; disable real Stripe checkout without deleting historical entitlements; preserve all user data.
C. Fix Learning V2 repeat-cycle support and finish-time races; regression tests, CI, browser/iPhone E2E.
D. Update README and product contracts; add founder story, privacy and independent preparation disclosures; confirm copyright/code-edition validity.
E. Only after review: controlled Production rollout and domain announcement.

## Verification boundary
This report is based on inspected GitHub source files, live Supabase status/SQL counts and Supabase security/performance advisors. It does NOT establish the current Twilio provider setup, Supabase Auth dashboard captcha/rate limits, email/SMS delivery, live website user flows, DNS availability, or independent correctness of all referenced code sections. No production writes, database changes, paid actions or SMS sends were performed.
