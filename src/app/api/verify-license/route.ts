/**
 * Short alias for licence re-checks: same request and reply as
 * /api/licence/validate ({ key, activationId } → { ok } or { ok: false, reason }).
 */
export { POST } from "@/app/api/licence/validate/route";
