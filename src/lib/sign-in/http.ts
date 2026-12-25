import { NextResponse, type NextRequest } from "next/server";
import { solanaChain } from "./chain";
import type { SignInDeps } from "./service";
import type { ServerRefusal } from "./shared";
import { signInSecret } from "./tokens";

/* Server only: what the three /api/sign-in routes share. */

/** The "__Host-" name makes the browser itself insist on Secure, Path=/ and no other domain. */
export const PASS_COOKIE = "__Host-levelup_pass";

export const passCookieOptions = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;

const STATUS: Partial<Record<ServerRefusal, number>> = { not_set_up: 503, bad_request: 400, other_site: 403, rpc_error: 502, internal: 500 };

export function reply(body: object, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export const refusal = (error: ServerRefusal, detail?: string) => reply({ error, detail }, STATUS[error] ?? 401);

export function signInDeps(): SignInDeps {
  const rpc = process.env.SOLANA_RPC_URL || process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
  return { secret: signInSecret(), chain: solanaChain(rpc), now: Date.now };
}

export const siteOf = (req: NextRequest) => req.headers.get("host") ?? "";

/** Another website must not sign a player in or out. Browsers name the asking site in Origin. */
export function fromOtherSite(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (origin === null) return false;
  try {
    return new URL(origin).host !== siteOf(req);
  } catch {
    return true;
  }
}
