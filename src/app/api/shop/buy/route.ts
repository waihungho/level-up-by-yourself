import type { NextRequest } from "next/server";
import { missingFields, readJson, respond } from "@/lib/api-route";
import { buyItem } from "@/lib/shop/shop-service";
import { walletFor } from "@/lib/sign-in/gate";

export async function POST(req: NextRequest) {
  const body = await readJson<Parameters<typeof buyItem>[0]>(req);
  if (!body) return missingFields();
  const { refused } = await walletFor(req, body.walletAddress, "shop/buy");
  if (refused) return refused;
  return respond("shop/buy", () => buyItem(body));
}
