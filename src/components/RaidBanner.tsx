"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { SlainOverlay } from "@/components/SlainOverlay";
import type { RaidView } from "@/hooks/useRaidLive";
import { Icon } from "@/components/ui/Icon";

/** Dashboard call-to-action for the weekly boss; shows the kill cinematic once after it falls. */
export function RaidBanner() {
  const [view, setView] = useState<RaidView | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/raid")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled) setView(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const boss = view?.boss;
  const def = view?.def;
  if (!boss || !def || boss.status === "expired") return null;

  if (boss.status === "defeated") {
    return (
      <>
        <SlainOverlay bossId={boss.id} bossName={def.name} />
        <Link href="/raid" className="lu-card lu-enter flex items-center gap-3 mb-4 active:scale-[0.98] transition-transform">
          <span className="lu-badge tone-amber">
            <Icon name="rank" size={22} />
          </span>
          <span className="flex-1 min-w-0">
            <span className="lu-display block text-[16px]">
              {def.name} was slain by {view?.participants ?? 0} raiders!
            </span>
            <span className="block text-[12px] text-lu-dim mt-0.5">See the leaderboard · next boss arrives Monday</span>
          </span>
          <Icon name="chevron" size={18} className="shrink-0 text-lu-dim" />
        </Link>
      </>
    );
  }

  // Share of health left, kept inside 0..1 for the bar.
  const hp = boss.maxHp > 0 ? Math.min(1, Math.max(0, boss.hpRemaining / boss.maxHp)) : 0;
  return (
    <Link href="/raid" className="lu-card lu-enter flex items-center gap-3 mb-4 active:scale-[0.98] transition-transform">
      <span className="lu-badge tone-coral">
        <Icon name="raid" size={22} />
      </span>
      <span className="flex-1 min-w-0">
        <span className="flex items-baseline justify-between gap-2">
          <span className="lu-display text-[16px] leading-tight min-w-0">{def.name} is attacking!</span>
          <span className="text-[13px] font-bold text-lu-bad shrink-0">{Math.round(hp * 100)}% HP</span>
        </span>
        <span className="lu-progress block my-1.5">
          <i style={{ transform: `scaleX(${hp})`, background: "var(--lu-bad)" }} />
        </span>
        <span className="block text-[12px] text-lu-dim">{view?.participants ?? 0} raiders · tap to join the raid</span>
      </span>
    </Link>
  );
}
