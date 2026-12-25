"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { SlainOverlay } from "@/components/SlainOverlay";
import type { RaidView } from "@/hooks/useRaidLive";
import { Icon } from "@/components/ui/Icon";

/** Dashboard call-to-action for the weekly boss; shows the kill cinematic once after it falls. */
export function RaidBanner({ fresh = false }: { fresh?: boolean }) {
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

  if (fresh && boss.status === "defeated") {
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

  if (fresh) {
    const hp = boss.hpRemaining / boss.maxHp;
    return (
      <Link href="/raid" className="lu-card lu-enter flex items-center gap-3 mb-4 active:scale-[0.98] transition-transform">
        <span className="lu-badge tone-coral">
          <Icon name="raid" size={22} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="flex items-baseline justify-between gap-2">
            <span className="lu-display text-[16px] truncate">{def.name} is attacking!</span>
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

  if (boss.status === "defeated") {
    return (
      <>
        <SlainOverlay bossId={boss.id} bossName={def.name} />
        <Link href="/raid" className="block mb-4 rounded-lg border border-yellow-700/60 bg-gray-900 p-3 hover:border-yellow-500 transition-colors">
          <span className="font-mono text-sm font-bold text-yellow-300">🏆 {def.name} was slain by {view?.participants ?? 0} raiders!</span>
          <p className="font-mono text-[10px] text-gray-400 mt-1">See the leaderboard · next boss arrives Monday</p>
        </Link>
      </>
    );
  }

  const pct = Math.round((boss.hpRemaining / boss.maxHp) * 100);
  return (
    <Link
      href="/raid"
      className="block mb-4 rounded-lg border border-red-700/60 bg-gradient-to-r from-red-950 to-gray-900 p-3 hover:border-red-500 transition-colors"
    >
      <div className="flex items-center justify-between font-mono">
        <span className="text-sm font-bold text-red-300">🐉 {def.name} is attacking!</span>
        <span className="text-xs text-gray-300">{pct}% HP</span>
      </div>
      <div className="h-2 mt-2 bg-gray-800 rounded-full overflow-hidden">
        <div className="h-full bg-red-600" style={{ width: `${pct}%` }} />
      </div>
      <p className="font-mono text-[10px] text-gray-400 mt-1">{view?.participants ?? 0} raiders · tap to join the raid</p>
    </Link>
  );
}
