"use client";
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

const ROLE_BADGE_COLORS = {
  future: "tone-sky",
  modern: "tone-grape",
  medieval: "tone-amber",
};

export function AgentCard({ agent, dimensions }: AgentCardProps) {
  const dimMap = dimensions
    ? new Map(dimensions.map((d) => [d.dimensionId, d.value]))
    : new Map<number, number>();
  const shiny = isShiny(agent.id);

  return (
    <Link href={`/agents/${agent.id}`} className="lu-card block active:translate-y-[2px] transition-transform">
      <div className="flex gap-3 items-center">
        <PixelSprite spriteSeed={agent.spriteSeed as Record<string, number>} role={agent.role} size={80} shiny={shiny} />
        <div className="flex-1 min-w-0">
          <div className="lu-display text-[18px] truncate">{agent.name}</div>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-[14px] text-lu-dim">{agent.roleTitle}</span>
            <span className={`lu-tag ${ROLE_BADGE_COLORS[agent.role]}`}>
              {agent.role}
            </span>
            {shiny && <ShinyBadge />}
          </div>
          {agent.character && (
            <p className="text-[12px] text-lu-dim mt-1.5 truncate">
              <span className="opacity-70">Character:</span> {agent.character}
            </p>
          )}
          {agent.objective && (
            <p className="text-[12px] text-lu-dim mt-0.5 truncate">
              <span className="opacity-70">Objective:</span> {agent.objective}
            </p>
          )}
        </div>
        {dimensions && dimensions.length > 0 && (
          <MiniRadar dimMap={dimMap} size={88} />
        )}
      </div>
    </Link>
  );
}
