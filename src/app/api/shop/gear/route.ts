import type { NextRequest } from "next/server";
import { missingFields, readJson, respond } from "@/lib/api-route";
import { upgradeGear } from "@/lib/shop/gear-service";
import { walletFor } from "@/lib/sign-in/gate";

export async function POST(req: NextRequest) {
  const body = await readJson<Parameters<typeof upgradeGear>[0]>(req);
  if (!body) return missingFields();
  const { refused } = await walletFor(req, body.walletAddress, "shop/gear");
  if (refused) return refused;
  return respond("shop/gear", () => upgradeGear(body));
}
