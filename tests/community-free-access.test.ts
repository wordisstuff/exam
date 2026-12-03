import assert from "node:assert/strict";
import test from "node:test";
import { communityFreePreviewEnabled } from "../lib/community-free-access.ts";

test("free access is only available for the specific PR Preview", () => {
  const enabled = {
    FREE_COMMUNITY_ACCESS_ENABLED: "true",
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_REF: "feature/learning-mode-v2",
  };
  assert.equal(communityFreePreviewEnabled(enabled), true);
  assert.equal(communityFreePreviewEnabled({ ...enabled, VERCEL_ENV: "production" }), false);
  assert.equal(communityFreePreviewEnabled({ ...enabled, VERCEL_ENV: "development" }), false);
  assert.equal(communityFreePreviewEnabled({ ...enabled, VERCEL_GIT_COMMIT_REF: "main" }), false);
  assert.equal(communityFreePreviewEnabled({ ...enabled, FREE_COMMUNITY_ACCESS_ENABLED: "false" }), false);
  assert.equal(communityFreePreviewEnabled({}), false);
});
