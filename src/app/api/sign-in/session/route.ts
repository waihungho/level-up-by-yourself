import type { NextRequest } from "next/server";
import { fromOtherSite, PASS_COOKIE, passCookieOptions, refusal, reply } from "@/lib/sign-in/http";
import type { SessionResponse } from "@/lib/sign-in/shared";
import { readPass, signInSecret } from "@/lib/sign-in/tokens";

/** Whose pass this browser holds, if any. */
export async function GET(req: NextRequest) {
  const secret = signInSecret();
  const pass = secret ? readPass(secret, req.cookies.get(PASS_COOKIE)?.value, Date.now()) : null;
  return reply({ ready: secret !== null, pass } satisfies SessionResponse);
}

/** Signs out. */
export async function DELETE(req: NextRequest) {
  if (fromOtherSite(req)) return refusal("other_site");
  const res = reply({ ok: true });
  res.cookies.set(PASS_COOKIE, "", { ...passCookieOptions, maxAge: 0 });
  return res;
}
