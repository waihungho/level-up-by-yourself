"use client";
import { RoleTag } from "@/components/ui/RoleTag";
import Link from "next/link";
import type { Agent, AgentDimension } from "@/lib/types";
import { PixelSprite } from "@/components/PixelSprite";
import { MiniRadar } from "@/components/DimensionChart";
import { ShinyBadge } from "@/components/ShinyBadge";
import { isShiny } from "@/lib/shiny";

interface AgentCardProps {
  agent: Agent;
  dimensions?: AgentDimension[];
}

export function AgentCard({ agent, dimensions }: AgentCardProps) {
  const dimMap = dimensions
    ? new Map(dimensions.map((d) => [d.dimensionId, d.value]))
    : new Map<number, number>();
  const shiny = isShiny(agent.id);

  return (
    <Link href={`/agents/${agent.id}`} className="lu-card block active:translate-y-[2px] transition-transform">
      <div className="flex gap-3 items-center">
        <PixelSprite spriteSeed={agent.spriteSeed as Record<string, number>} role={agent.role} size={72} shiny={shiny} />
        <div className="flex-1 min-w-0">
          <div className="lu-display text-[18px] truncate">{agent.name}</div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
            <span className="text-[14px] text-lu-dim">{agent.roleTitle}</span>
            <RoleTag role={agent.role} />
            {shiny && <ShinyBadge />}
          </div>
        </div>
        {dimensions && dimensions.length > 0 && <MiniRadar dimMap={dimMap} size={76} />}
      </div>
      {(agent.character || agent.objective) && (
        <div className="mt-2 pt-2 border-t border-lu-line/60 space-y-1 text-[13px] leading-snug text-lu-dim">
          {agent.character && (
            <p className="line-clamp-2">
              <span className="font-bold">Character:</span> {agent.character}
            </p>
          )}
          {agent.objective && (
            <p className="line-clamp-2">
              <span className="font-bold">Objective:</span> {agent.objective}
            </p>
          )}
        </div>
      )}
    </Link>
  );
}
