import type { NextRequest } from "next/server";
import { standing } from "@/lib/sign-in/gate";
import { fromOtherSite, PASS_COOKIE, passCookieOptions, refusal, reply } from "@/lib/sign-in/http";
import type { SessionResponse } from "@/lib/sign-in/shared";
import { signInSecret } from "@/lib/sign-in/tokens";

/** Whose pass this browser holds, if any, and with `?wallet=` where that wallet would be refused without a new sign-in. */
export async function GET(req: NextRequest) {
  const secret = signInSecret();
  const now = secret ? await standing(req, secret, req.nextUrl.searchParams.get("wallet")) : { pass: null, refuses: [] };
  return reply({ ready: secret !== null, ...now } satisfies SessionResponse);
}

/** Signs out. */
export async function DELETE(req: NextRequest) {
  if (fromOtherSite(req)) return refusal("other_site");
  const res = reply({ ok: true });
  res.cookies.set(PASS_COOKIE, "", { ...passCookieOptions, maxAge: 0 });
  return res;
}
