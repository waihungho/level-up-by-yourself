"use client";
import { useEffect, useState } from "react";
import { useGame } from "@/components/GameProvider";
import { AgentCard } from "@/components/AgentCard";
import { getAgentsWithDimensions } from "@/lib/db";
import type { AgentDimension } from "@/lib/types";
import { DIMENSIONS } from "@/lib/constants";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { useRouter } from "next/navigation";

function getTotalAbility(dims: AgentDimension[] | undefined): number {
  if (!dims) return 0;
  return DIMENSIONS.reduce((sum, dim) => {
    const ad = dims.find((d) => d.dimensionId === dim.id);
    return sum + (ad ? ad.value : 10);
  }, 0);
}

export default function AgentsPage() {
  const { player, agents, loading } = useGame();
  const router = useRouter();
  const [agentDimensions, setAgentDimensions] = useState<Record<string, AgentDimension[]>>({});

  useEffect(() => {
    if (!loading && !player) router.push("/");
  }, [loading, player, router]);

  useEffect(() => {
    async function loadDimensions() {
      const fulls = await getAgentsWithDimensions(agents.map((a) => a.id));
      setAgentDimensions(Object.fromEntries(fulls.map((a) => [a.id, a.dimensions])));
    }
    if (agents.length > 0) loadDimensions();
  }, [agents]);

  if (loading || !player) return null;

  return (
    <main className="lu-page">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Your Agents</h1>
        <Link href="/summon" className="lu-btn lu-btn-primary">
          <Icon name="summon" size={18} />
          Summon
        </Link>
      </div>

      <div className="mb-6 bg-gray-900 border border-gray-800 rounded-lg p-4 text-center">
        <p className="font-mono text-sm text-gray-500 animate-pulse">Mint NFT coming soon..</p>
      </div>

      {agents.length === 0 ? (
        <div className="lu-card text-center py-10">
          <p className="lu-display text-[18px] mb-1">No agents yet</p>
          <p className="text-lu-dim text-[14px] mb-5">Your first one is waiting to be summoned.</p>
          <Link href="/summon" className="lu-btn lu-btn-primary">
            <Icon name="summon" size={18} />
            Summon your first agent
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {[...agents]
            .sort((a, b) => getTotalAbility(agentDimensions[b.id]) - getTotalAbility(agentDimensions[a.id]))
            .map((agent) => (
            <AgentCard key={agent.id} agent={agent} dimensions={agentDimensions[agent.id]} />
          ))}
        </div>
      )}
    </main>
  );
}
