import type { NextRequest } from "next/server";
import { readJson } from "@/lib/api-route";
import { fromOtherSite, refusal, reply, signInDeps, siteOf } from "@/lib/sign-in/http";
import { startSignIn } from "@/lib/sign-in/service";

/** `{ wallet, secretHash }` → a number for that wallet that ends after 5 minutes. */
export async function POST(req: NextRequest) {
  if (fromOtherSite(req)) return refusal("other_site");
  const result = startSignIn(signInDeps(), (await readJson<object>(req)) ?? {}, siteOf(req));
  return "error" in result ? refusal(result.error) : reply(result);
}
