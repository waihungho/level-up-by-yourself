"use client";
import { useGame } from "@/components/GameProvider";
import { useDailyTasks } from "@/components/DailyTasks";
import { PixelSprite } from "@/components/PixelSprite";
import { isShiny } from "@/lib/shiny";
import { AgentScene } from "@/components/room/AgentScene";
import { useUnifiedWallet } from "@/hooks/useUnifiedWallet";
import { createPaymentTransaction, confirmTransaction } from "@/lib/sol-payment";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { RaidBanner } from "@/components/RaidBanner";
import { WhatsNewBanner } from "@/components/WhatsNewBanner";
import { EventBanner } from "@/components/EventBanner";
import { GemChip } from "@/components/GemChip";
import { checkInOncePerDay } from "@/lib/pass/checkin-client";
import { CherryLegalLinks } from "@/components/CherryLegalLinks";
import { SignInAccount } from "@/components/sign-in/SignInAccount";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Burst } from "@/components/ui/Burst";
import { Loading } from "@/components/ui/Loading";
import { DAILY_TASKS } from "@/lib/constants";

const DONATION_SOL = 0.05;

const PLACES: { href: string; label: string; icon: IconName; tone: string }[] = [
  { href: "/agents", label: "View Agents", icon: "agents", tone: "tone-sky" },
  { href: "/summon", label: "Summon Agent", icon: "summon", tone: "tone-grape" },
  { href: "/shop", label: "Shop", icon: "gem", tone: "tone-rose" },
  { href: "/pass", label: "Season Pass", icon: "pass", tone: "tone-amber" },
  { href: "/expeditions", label: "Expeditions", icon: "compass", tone: "tone-mint" },
  { href: "/life", label: "Real Life", icon: "life", tone: "tone-sun" },
  { href: "/story", label: "Story & Events", icon: "story", tone: "tone-coral" },
  { href: "/guide", label: "How to play", icon: "guide", tone: "tone-leaf" },
];

function DailyTaskList() {
  const { player, completedTasks, completing, error, handleComplete } = useDailyTasks();
  // The task whose reward is floating up right now.
  const [celebrating, setCelebrating] = useState<string | null>(null);
  if (!player) return null;

  const doneCount = DAILY_TASKS.filter((t) => completedTasks.includes(t.name)).length;
  const allDone = doneCount === DAILY_TASKS.length;

  async function complete(name: string) {
    setCelebrating(name);
    await handleComplete(name);
  }

  return (
    <section className="lu-card">
      <div className="flex items-baseline justify-between mb-2">
        <h2 className="text-[17px]">Daily Tasks</h2>
        <span className={`text-[13px] font-bold ${allDone ? "text-lu-good" : "text-lu-dim"}`}>
          {allDone ? "All done!" : `${doneCount} of ${DAILY_TASKS.length}`}
        </span>
      </div>
      <div className="lu-progress mb-3" role="progressbar" aria-valuemin={0} aria-valuemax={DAILY_TASKS.length} aria-valuenow={doneCount} aria-label="Daily tasks done">
        <i style={{ transform: `scaleX(${doneCount / DAILY_TASKS.length})` }} />
      </div>
      {error && <p className="text-lu-bad text-[13px] mb-2" role="alert">{error}</p>}
      <ul className="space-y-2">
        {DAILY_TASKS.map((task) => {
          const done = completedTasks.includes(task.name);
          const busy = completing === task.name;
          return (
            <li key={task.name}>
              <button
                type="button"
                onClick={() => complete(task.name)}
                disabled={done || busy}
                className="relative w-full flex items-center gap-3 min-h-[56px] px-3 py-2 text-left bg-lu-surface-2 active:enabled:scale-[0.98] transition-transform"
                style={{ borderRadius: "var(--lu-radius-btn)", touchAction: "manipulation", WebkitTapHighlightColor: "transparent" }}
              >
                <span className="relative shrink-0">
                  <span
                    className={`grid place-items-center w-7 h-7 rounded-full ${
                      done ? "bg-lu-good text-lu-bg lu-pop" : "border-2 border-lu-dim"
                    } ${busy ? "animate-pulse" : ""}`}
                  >
                    {done && <Icon name="check" size={18} />}
                  </span>
                  {done && celebrating === task.name && <Burst />}
                </span>
                <span className="flex-1 min-w-0">
                  <span className={`block font-bold text-[15px] leading-tight ${done ? "text-lu-dim line-through decoration-1" : ""}`}>{task.name}</span>
                  <span className="block text-[12px] text-lu-dim leading-tight mt-0.5">{task.description}</span>
                </span>
                <span className={`lu-display shrink-0 inline-flex items-center gap-1 text-[15px] ${done ? "text-lu-dim" : "text-lu-accent"}`}>
                  <Icon name="star" size={15} solid />+{task.abilityPoints}
                </span>
                {done && celebrating === task.name && (
                  <span className="lu-display lu-rise absolute right-3 top-1 text-[18px] text-lu-accent pointer-events-none" aria-hidden="true">
                    +{task.abilityPoints}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}


export default function Dashboard() {
  const { player, agents, loading } = useGame();
  const { publicKey, connected, sendTransaction, connection } = useUnifiedWallet();
  const router = useRouter();
  const [donating, setDonating] = useState(false);
  const [donateStatus, setDonateStatus] = useState<"idle" | "success" | "error">("idle");

  async function handleDonate() {
    if (!publicKey || !connected || donating) return;
    setDonating(true);
    setDonateStatus("idle");
    try {
      const tx = await createPaymentTransaction(connection, publicKey, DONATION_SOL);
      const signature = await sendTransaction(tx, connection);
      const confirmed = await confirmTransaction(connection, signature);
      setDonateStatus(confirmed ? "success" : "error");
    } catch {
      setDonateStatus("error");
    }
    setDonating(false);
    setTimeout(() => setDonateStatus("idle"), 3000);
  }

  useEffect(() => {
    if (!loading && !player) {
      router.push("/");
    }
  }, [loading, player, router]);

  // Daily Season Pass check-in (login XP + streak); at most one request per UTC day.
  const playerWallet = player?.walletAddress;
  useEffect(() => {
    if (playerWallet) void checkInOncePerDay(playerWallet);
  }, [playerWallet]);

  if (loading) {
    return (
      <main className="lu-page flex items-center justify-center">
        <Loading label="Waking your agents" />
      </main>
    );
  }

  if (!player) return null;

  return (
    <main className="lu-page">
      <header className="flex items-center gap-2 mb-4">
        <div className="flex-1 min-w-0">
          <h1 className="text-[22px] truncate">Level Up</h1>
          <p className="text-[12px] font-bold text-lu-dim">by Yourself</p>
        </div>
        <GemChip />
        <Link href="/seeker-task" className="lu-chip shrink-0">
          <Image src="/seeker-icon.png" alt="" width={20} height={20} className="rounded-sm" />
          Seeker Task
        </Link>
      </header>

      <WhatsNewBanner />
      <EventBanner />
      <RaidBanner />

      <section className="lu-card" style={{ padding: 10 }}>
        <div className="flex items-baseline justify-between px-1 pt-0.5 pb-2">
          <h2 className="text-[17px]">My Agents</h2>
          <span className="text-[13px] font-bold text-lu-dim">{agents.length} at home</span>
        </div>
        <AgentScene agents={agents} />
        {agents.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pt-3 pb-1 px-0.5">
            {agents.map((agent) => (
              <Link key={agent.id} href={`/agents/${agent.id}`} className="flex flex-col items-center shrink-0 w-[68px] active:scale-95 transition-transform">
                <span className="block p-1 bg-lu-surface-2 border-lu-line" style={{ borderWidth: "var(--lu-border-w)", borderRadius: "var(--lu-radius-btn)" }}>
                  <PixelSprite spriteSeed={agent.spriteSeed as Record<string, number>} role={agent.role} size={56} shiny={isShiny(agent.id)} />
                </span>
                <span className="text-[12px] font-bold text-lu-dim mt-1 max-w-full truncate">{agent.name}</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <div className="mt-4">
        <DailyTaskList />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="lu-card flex items-center gap-3">
          <span className="lu-badge tone-grape">
            <Icon name="star" size={22} solid />
          </span>
          <div className="min-w-0">
            <div className="lu-display text-[26px] leading-none">{player.abilityScore}</div>
            <div className="text-[12px] font-bold text-lu-dim mt-1">Ability Score</div>
          </div>
        </div>
        <div className="lu-card flex items-center gap-3">
          <span className="lu-badge tone-mint">
            <Icon name="agents" size={22} />
          </span>
          <div className="min-w-0">
            <div className="lu-display text-[26px] leading-none">{agents.length}</div>
            <div className="text-[12px] font-bold text-lu-dim mt-1">Agents</div>
          </div>
        </div>
      </div>

      <nav aria-label="Places" className="mt-5 grid grid-cols-2 gap-x-3 gap-y-2">
        {PLACES.map((p) => (
          <Link key={p.href} href={p.href} className="lu-tile">
            <span className={`lu-badge ${p.tone}`}>
              <Icon name={p.icon} size={22} />
            </span>
            <span className="min-w-0">{p.label}</span>
          </Link>
        ))}
      </nav>

      <SignInAccount wallet={player.walletAddress} />

      {connected && (
        <section className="lu-card mt-5 text-center">
          <p className="text-[13px] text-lu-dim mb-3">Support development</p>
          <button type="button" onClick={handleDonate} disabled={donating} className="lu-btn lu-btn-primary">
            <Icon name="heart" size={18} solid />
            {donating ? "Processing..." : `Donate ${DONATION_SOL} SOL`}
          </button>
          {donateStatus === "success" && <p className="mt-2 text-[13px] text-lu-good" role="status">Thank you for your support!</p>}
          {donateStatus === "error" && <p className="mt-2 text-[13px] text-lu-bad" role="alert">Transaction failed. Please try again.</p>}
        </section>
      )}
      <CherryLegalLinks />
    </main>
  );
}
