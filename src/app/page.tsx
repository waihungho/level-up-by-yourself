"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useGame } from "@/components/GameProvider";
import { WalletConnectButton } from "@/components/WalletConnectButton";
import Link from "next/link";
import { CherryLegalLinks } from "@/components/CherryLegalLinks";
import { VersionText } from "@/components/sign-in/VersionText";
import { PixelSprite } from "@/components/PixelSprite";
import { Icon, type IconName } from "@/components/ui/Icon";
import type { RoleCategory } from "@/lib/types";

const FEATURES: { title: string; desc: string; icon: IconName; tone: string }[] = [
  { title: "50 Dimensions", desc: "Each agent has 50 unique ability dimensions", icon: "star", tone: "tone-grape" },
  { title: "Daily Growth", desc: "Agents grow autonomously every day", icon: "life", tone: "tone-sun" },
  { title: "Unique Agents", desc: "Every agent is one-of-a-kind with procedural pixel art", icon: "agents", tone: "tone-sky" },
];

/** Three sample agents (one per era) greeting the visitor; drawn by the game's own sprite code. */
const HEROES: { role: RoleCategory; seed: Record<string, number> }[] = [
  { role: "medieval", seed: { bodyType: 3, headType: 5, eyeType: 1, weaponType: 2, auraType: 4, colorSeed: 10 } },
  { role: "future", seed: { bodyType: 17, headType: 7, eyeType: 7, weaponType: 12, auraType: 2, colorSeed: 84 } },
  { role: "modern", seed: { bodyType: 10, headType: 16, eyeType: 4, weaponType: 7, auraType: 13, colorSeed: 47 } },
];

export default function Home() {
  const { player } = useGame();
  const router = useRouter();

  useEffect(() => {
    if (player) router.push("/dashboard");
  }, [player, router]);

  return (
    <main className="lu-page flex flex-col items-center justify-center text-center" style={{ paddingBottom: 32 }}>
      <div className="flex items-end justify-center gap-1 mb-4" aria-hidden="true">
        {HEROES.map((h, i) => (
          <span key={h.role} className="lu-idle" style={{ animationDelay: `${-i * 0.35}s` }}>
            <PixelSprite spriteSeed={h.seed} role={h.role} size={i === 1 ? 96 : 72} />
          </span>
        ))}
      </div>
      <h1 className="text-[34px] md:text-[52px] font-bold leading-none mb-3">
        Level Up
        <span className="block text-[20px] md:text-[28px] text-lu-accent mt-1">by Yourself</span>
      </h1>
      <p className="text-lu-dim text-[16px] mb-8 max-w-xs">Summon unique AI agents. Watch them grow. Build your team.</p>

      <ul className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-8 w-full max-w-2xl text-left">
        {FEATURES.map((f) => (
          <li key={f.title} className="lu-card flex items-center gap-3">
            <span className={`lu-badge ${f.tone}`}>
              <Icon name={f.icon} size={22} />
            </span>
            <span className="min-w-0">
              <span className="lu-display block text-[16px]">{f.title}</span>
              <span className="block text-[13px] text-lu-dim leading-snug">{f.desc}</span>
            </span>
          </li>
        ))}
      </ul>

      <WalletConnectButton />

      {player && (
        <Link href="/dashboard" className="lu-btn lu-btn-primary mt-6">
          Enter Game
          <Icon name="chevron" size={18} />
        </Link>
      )}
      <VersionText />
      <CherryLegalLinks />
    </main>
  );
}
