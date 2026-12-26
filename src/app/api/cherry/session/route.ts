import { NextResponse } from "next/server";
import { LaunchTokenError, verifyLaunchToken } from "@cherrydotfun/miniapp-sdk";
import { CHERRY_APP_ID } from "@/lib/cherry/config";
import { issuePass, signInSecret } from "@/lib/sign-in/tokens";

/** Cherry gives a new proof at every start, so the pass made from it can be short. */
const CHERRY_PASS_MS = 12 * 60 * 60 * 1000;

/**
 * Exchanges a Cherry launch token for the verified player identity. The token is checked against
 * Cherry's keys, issuer, audience, expiry and app ID; anything else gets a 401.
 * The answer carries a pass for that wallet: browsers send no cookie of ours inside Cherry's frame, so
 * the page keeps it in memory and sends it as a header (lib/sign-in/cherry-pass.ts).
 */
export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ error: "missing_token" }, { status: 401 });
  try {
    const claims = await verifyLaunchToken(token, { appId: CHERRY_APP_ID });
    const secret = signInSecret();
    return NextResponse.json(
      {
        wallet: claims.sub,
        cherryId: claims.cherry_id ?? claims.sub,
        displayName: claims.user?.display_name ?? null,
        pass: secret && issuePass(secret, claims.sub, Date.now(), CHERRY_PASS_MS).token,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (e) {
    const code = e instanceof LaunchTokenError ? e.code : "invalid_token";
    if (code === "JWKS_UNAVAILABLE") return NextResponse.json({ error: code }, { status: 503 });
    return NextResponse.json({ error: code }, { status: 401 });
  }
}
