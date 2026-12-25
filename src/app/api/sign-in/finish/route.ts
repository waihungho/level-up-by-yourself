import type { NextRequest } from "next/server";
import { readJson } from "@/lib/api-route";
import { fromOtherSite, PASS_COOKIE, passCookieOptions, refusal, reply, signInDeps } from "@/lib/sign-in/http";
import { finishSignIn } from "@/lib/sign-in/service";
import { PASS_TTL_MS } from "@/lib/sign-in/shared";

/** `{ challenge, secret, way, signature? }` → the pass as a cookie, or `pending` while Solana does not show the transaction yet. */
export async function POST(req: NextRequest) {
  if (fromOtherSite(req)) return refusal("other_site");
  const { response, passToken } = await finishSignIn(signInDeps(), (await readJson<object>(req)) ?? {});
  if ("error" in response) return refusal(response.error, response.detail);
  const res = reply(response);
  if (passToken) res.cookies.set(PASS_COOKIE, passToken, { ...passCookieOptions, maxAge: PASS_TTL_MS / 1000 });
  return res;
}
