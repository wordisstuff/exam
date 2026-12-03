/** Controlled free community education preview; cannot turn on for Production. */
export function communityFreePreviewEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return (
    env.FREE_COMMUNITY_ACCESS_ENABLED === "true" &&
    env.VERCEL_ENV === "preview" &&
    env.VERCEL_GIT_COMMIT_REF === "feature/learning-mode-v2"
  );
}
