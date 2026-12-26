import type { NextRequest } from "next/server";
import { missingFields, readJson, respond, serviceDeps } from "@/lib/api-route";
import { walletFor } from "@/lib/sign-in/gate";
import { takeTurn } from "@/lib/tactical/battle-service";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const body = await readJson<Parameters<typeof takeTurn>[0]>(req);
  if (!body) return missingFields();
  // A running fight may always end. Its session id is known only to the page that started it.
  const { refused } = await walletFor(req, body.walletAddress, "battle/turn", { always: true });
  if (refused) return refused;
  return respond("battle/turn", () => takeTurn(body, serviceDeps()));
}
