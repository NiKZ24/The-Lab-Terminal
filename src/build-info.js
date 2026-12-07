// Public build provenance only. No user, account, provider or deployment secrets.
export function buildInfo(env = {}) {
  const stage = ["production", "preview", "development"].includes(env.VERCEL_ENV) ? env.VERCEL_ENV : "unknown";
  const branch = ["main", "v4-evidence-desk"].includes(env.VERCEL_GIT_COMMIT_REF) ? env.VERCEL_GIT_COMMIT_REF : null;
  const raw = env.VERCEL_GIT_COMMIT_SHA;
  const sha = typeof raw === "string" && raw.length === 40 && /^[0-9a-f]{40}$/i.test(raw) ? raw.toLowerCase() : null;
  return { stage, branch, sha };
}
export function buildLabel(info) {
  return [info.stage === "unknown" ? "Environment unverified" : info.stage, info.branch || "branch unverified", info.sha ? info.sha.slice(0, 7) : "commit unverified"].join(" · ");
}
