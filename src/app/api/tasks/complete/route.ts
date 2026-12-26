import type { NextRequest } from "next/server";
import { missingFields, readJson, respond } from "@/lib/api-route";
import { walletFor } from "@/lib/sign-in/gate";
import { completeDailyTask } from "@/lib/summon-service";

export async function POST(req: NextRequest) {
  const body = await readJson<Parameters<typeof completeDailyTask>[0]>(req);
  if (!body) return missingFields();
  const { refused } = await walletFor(req, body.walletAddress, "tasks/complete");
  if (refused) return refused;
  return respond("tasks/complete", () => completeDailyTask(body));
}
