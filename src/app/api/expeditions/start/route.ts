import type { NextRequest } from "next/server";
import { missingFields, readJson, respond } from "@/lib/api-route";
import { startExpedition } from "@/lib/expeditions/expedition-service";
import { walletFor } from "@/lib/sign-in/gate";

export async function POST(req: NextRequest) {
  const body = await readJson<Parameters<typeof startExpedition>[0]>(req);
  if (!body) return missingFields();
  const { refused } = await walletFor(req, body.walletAddress, "expeditions/start");
  if (refused) return refused;
  return respond("expeditions/start", () => startExpedition(body));
}
