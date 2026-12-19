import { NextResponse } from "next/server";
import { LaunchTokenError, verifyLaunchToken } from "@cherrydotfun/miniapp-sdk";
import { CHERRY_APP_ID } from "@/lib/cherry/config";

/**
 * Exchanges a Cherry launch token for the verified player identity. The token is checked against
 * Cherry's keys, issuer, audience, expiry and app ID; anything else gets a 401.
 */
export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ error: "missing_token" }, { status: 401 });
  try {
    const claims = await verifyLaunchToken(token, { appId: CHERRY_APP_ID });
    return NextResponse.json({
      wallet: claims.sub,
      cherryId: claims.cherry_id ?? claims.sub,
      displayName: claims.user?.display_name ?? null,
    });
  } catch (e) {
    const code = e instanceof LaunchTokenError ? e.code : "invalid_token";
    if (code === "JWKS_UNAVAILABLE") return NextResponse.json({ error: code }, { status: 503 });
    return NextResponse.json({ error: code }, { status: 401 });
  }
}
