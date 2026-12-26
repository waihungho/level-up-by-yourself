import type { NextRequest } from "next/server";
import { missingFields, readJson, respond } from "@/lib/api-route";
import { checkIn } from "@/lib/pass/pass-service";
import { walletFor } from "@/lib/sign-in/gate";

export async function POST(req: NextRequest) {
  const body = await readJson<Record<string, unknown>>(req);
  if (!body) return missingFields();
  const { refused } = await walletFor(req, body.walletAddress, "pass/checkin");
  if (refused) return refused;
  return respond("pass/checkin", () => checkIn({ walletAddress: body.walletAddress }));
}
