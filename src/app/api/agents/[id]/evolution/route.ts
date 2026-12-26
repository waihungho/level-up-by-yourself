import type { NextRequest } from "next/server";
import { missingFields, readJson, respond } from "@/lib/api-route";
import { evolveAgent, getEvolution } from "@/lib/evolution-service";
import { walletFor } from "@/lib/sign-in/gate";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return respond("evolution GET", () => getEvolution(id));
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await readJson<{ walletAddress?: unknown; path?: unknown }>(req);
  if (!body) return missingFields();
  const { refused } = await walletFor(req, body.walletAddress, "evolution");
  if (refused) return refused;
  return respond("evolution POST", () => evolveAgent({ ...body, agentId: id }));
}
