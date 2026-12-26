import type { NextRequest } from "next/server";
import { missingFields, readJson, respond } from "@/lib/api-route";
import { walletFor } from "@/lib/sign-in/gate";
import { summon } from "@/lib/summon-service";
import { verifySolPayment } from "@/lib/verify-payment";

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const body = await readJson<Parameters<typeof summon>[0]>(req);
  if (!body) return missingFields();
  // With a signature the summon is already paid; the payment itself is then checked on Solana.
  const { refused } = await walletFor(req, body.walletAddress, "summon", { always: typeof body.signature === "string" && body.signature !== "" });
  if (refused) return refused;
  return respond("summon", () => summon(body, { verify: verifySolPayment }));
}
