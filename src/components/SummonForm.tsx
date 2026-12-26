"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useGame } from "@/components/GameProvider";
import { useUnifiedWallet } from "@/hooks/useUnifiedWallet";
import { generateInitialDimensions, generateSpriteSeed } from "@/lib/agent-init";
import { summonAgent } from "@/lib/db";
import { createPaymentTransaction, confirmTransaction } from "@/lib/sol-payment";
import { ROLE_WEIGHTS, SUMMON_COOLDOWN_DAYS, SUMMON_COST_SOL } from "@/lib/constants";
import { savingFetch, SIGN_IN_FIRST } from "@/lib/sign-in/ask";
import { summonMemo } from "@/lib/payment-memos";
import { isSupabaseConfigured } from "@/lib/supabase";
import { isShiny, SHINY_ODDS } from "@/lib/shiny";
import { PixelSprite } from "@/components/PixelSprite";
import type { Agent, RoleCategory, DimensionCategory } from "@/lib/types";

const ROLE_OPTIONS: { value: RoleCategory; label: string; icon: string }[] = [
  { value: "future", icon: "🤖", label: "Future" },
  { value: "modern", icon: "💼", label: "Modern" },
  { value: "medieval", icon: "⚔️", label: "Medieval" },
];

const ROLE_TITLES: Record<RoleCategory, { title: string; icon: string }[]> = {
  future: [
    { title: "AI Robot", icon: "🤖" }, { title: "AI Brain", icon: "🧠" }, { title: "Cyborg", icon: "🦾" },
    { title: "Quantum Hacker", icon: "⚛️" }, { title: "Nanosmith", icon: "🔬" }, { title: "Starweaver", icon: "🌌" },
    { title: "Synthoid", icon: "💠" }, { title: "Void Pilot", icon: "🚀" }, { title: "Data Wraith", icon: "👻" },
    { title: "Chrono Agent", icon: "⏳" }, { title: "Plasma Sage", icon: "⚡" }, { title: "Neuro Link", icon: "🔗" },
  ],
  modern: [
    { title: "Developer", icon: "💻" }, { title: "Doctor", icon: "🩺" }, { title: "Scientist", icon: "🔬" },
    { title: "Engineer", icon: "⚙️" }, { title: "Strategist", icon: "♟️" }, { title: "Analyst", icon: "📊" },
    { title: "Architect", icon: "🏗️" }, { title: "Hacker", icon: "🖥️" }, { title: "Professor", icon: "📚" },
    { title: "Diplomat", icon: "🤝" }, { title: "Journalist", icon: "📰" }, { title: "Trader", icon: "📈" },
  ],
  medieval: [
    { title: "Warrior", icon: "⚔️" }, { title: "Magician", icon: "🪄" }, { title: "Necromancer", icon: "💀" },
    { title: "Shaman", icon: "🔮" }, { title: "Paladin", icon: "🛡️" }, { title: "Alchemist", icon: "⚗️" },
    { title: "Ranger", icon: "🏹" }, { title: "Druid", icon: "🌿" }, { title: "Berserker", icon: "🪓" },
    { title: "Sorcerer", icon: "✨" }, { title: "Monk", icon: "🧘" }, { title: "Assassin", icon: "🗡️" },
  ],
};

const WEIGHT_DISPLAY: Record<string, string> = {
  high: "\u2191\u2191",
  medium: "\u2191",
  low: "\u2193",
};

const SUMMON_ERRORS: Record<string, string> = {
  cooldown: `Your free summon recharges every ${SUMMON_COOLDOWN_DAYS} days. Pay to summon now instead.`,
  payment_invalid: "We couldn't verify your payment yet. Wait a few seconds and press Summon again (you won't be charged twice).",
  signature_used: "That payment was already used for a summon.",
  name_taken: "That name is taken. Pick another one (your payment is kept for the retry).",
  invalid_fields: "Please fill in every field (name up to 30 characters).",
  invalid_role: "Please pick a role.",
  not_owner: "Your player profile wasn't found. Reconnect your wallet and try again.",
  sign_in: SIGN_IN_FIRST,
};

const CATEGORY_ORDER: DimensionCategory[] = ["Mental", "Technical", "Social", "Physical", "Spiritual"];

export function SummonForm({ free = false }: { free?: boolean }) {
  const router = useRouter();
  const { player, refreshAgents } = useGame();
  const { publicKey, connected, sendTransaction, connection } = useUnifiedWallet();

  const [name, setName] = useState("");
  const [role, setRole] = useState<RoleCategory | null>(null);
  const [roleTitle, setRoleTitle] = useState("");
  const [character, setCharacter] = useState("");
  const [objective, setObjective] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Signature of a confirmed summon payment whose summon request hasn't succeeded yet (retry without paying again). */
  const [paidSignature, setPaidSignature] = useState<string | null>(null);
  /** A freshly summoned shiny agent, shown in a reveal before going to its page. */
  const [shinyAgent, setShinyAgent] = useState<Agent | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!player || !role) return;

    setSubmitting(true);
    setError(null);

    try {
      // Payment required only when not a free summon. A payment whose summon request failed is reused, never re-charged.
      let signature: string | null = paidSignature;
      if (!free && !signature) {
        if (!publicKey || !connected) {
          setError("Please connect your wallet to pay for summon.");
          setSubmitting(false);
          return;
        }

        const tx = await createPaymentTransaction(connection, publicKey, SUMMON_COST_SOL, summonMemo(publicKey.toBase58()));
        try {
          signature = await sendTransaction(tx, connection);
        } catch (walletErr: unknown) {
          const em = walletErr instanceof Error ? walletErr.message : "";
          if (/reject|cancel|denied/i.test(em)) {
            setError("Transaction cancelled.");
          } else {
            setError(`Wallet error: ${em.slice(0, 80)}`);
          }
          setSubmitting(false);
          return;
        }

        const confirmed = await confirmTransaction(connection, signature);
        if (!confirmed) {
          setError("Transaction not confirmed on chain. Please try again.");
          setSubmitting(false);
          return;
        }
        setPaidSignature(signature);
      }

      let agent: Agent;
      if (isSupabaseConfigured) {
        // The server rolls the starting stats and checks the cooldown or the payment.
        const body = JSON.stringify({
          walletAddress: player.walletAddress,
          name: name.trim(),
          role,
          roleTitle: roleTitle.trim(),
          character: character.trim(),
          objective: objective.trim(),
          signature: free ? null : signature,
        });
        // A paid summon is already paid here, so nothing may stand in its way.
        const ask = free ? ({ step: "agents", about: "other", label: `Summon ${name.trim()}` } as const) : undefined;
        const res = await savingFetch(player.walletAddress, "/api/summon", { method: "POST", body }, ask);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(SUMMON_ERRORS[data.error as string] ?? "Failed to summon agent. Please try again.");
        agent = data.agent as Agent;
        setPaidSignature(null);
      } else {
        // Demo mode (no Supabase): everything stays in this browser.
        agent = await summonAgent({
          playerId: player.id,
          name: name.trim(),
          role,
          roleTitle: roleTitle.trim(),
          character: character.trim(),
          objective: objective.trim(),
          spriteSeed: generateSpriteSeed(role, name, character),
          initialDimensions: generateInitialDimensions(role),
        });
      }

      await refreshAgents();
      if (isShiny(agent.id)) setShinyAgent(agent);
      else router.push(`/agents/${agent.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to summon agent. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (shinyAgent) {
    return (
      <div className="font-mono text-center py-10 animate-fadeIn">
        <p className="text-yellow-300 text-3xl font-bold tracking-widest animate-victoryBounce">✦ SHINY! ✦</p>
        <div className="flex justify-center my-6">
          <PixelSprite
            spriteSeed={shinyAgent.spriteSeed as Record<string, number>}
            role={shinyAgent.role}
            size={160}
            shiny
          />
        </div>
        <p className="text-white text-lg font-bold">{shinyAgent.name}</p>
        <p className="text-gray-400 text-sm mt-1">A 1-in-{SHINY_ODDS} shiny variant. Same stats, rarer look.</p>
        <button
          type="button"
          onClick={() => router.push(`/agents/${shinyAgent.id}`)}
          className="mt-6 px-6 py-3 rounded font-bold bg-yellow-500 hover:bg-yellow-400 text-gray-950 transition-colors"
        >
          Meet {shinyAgent.name}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 font-mono">
      {/* Name */}
      <div>
        <label htmlFor="name" className="block text-sm text-gray-400 mb-1">
          Name
        </label>
        <input
          id="name"
          type="text"
          required
          maxLength={30}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full bg-gray-900 border border-gray-700 rounded px-3 py-2 text-white focus:outline-none focus:border-cyan-500"
          placeholder="Agent name"
        />
      </div>

      {/* Role Category */}
      <div>
        <label className="block text-sm text-gray-400 mb-2">Role Category</label>
        <div className="grid grid-cols-3 gap-2">
          {ROLE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => { setRole(opt.value); setRoleTitle(""); }}
              className={`flex flex-col items-center px-1 py-3 rounded border text-center text-sm transition-colors ${
                role === opt.value
                  ? "border-cyan-500 bg-cyan-500/10 text-cyan-400"
                  : "border-gray-700 bg-gray-900 text-gray-400 hover:border-gray-500"
              }`}
            >
              <span className="text-2xl mb-1" aria-hidden="true">{opt.icon}</span>
              {opt.label}
            </button>
          ))}
        </div>

        {/* Role weight preview */}
        {role && (
          <div className="mt-3 p-3 bg-gray-900 border border-gray-800 rounded text-sm text-gray-400">
            <span className="text-gray-500 mr-2">{role.charAt(0).toUpperCase() + role.slice(1)}:</span>
            {CATEGORY_ORDER.map((cat) => (
              <span key={cat} className="mr-3">
                {cat} {WEIGHT_DISPLAY[ROLE_WEIGHTS[role][cat]]}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Role Title */}
      {role && (
        <div>
          <label className="block text-sm text-gray-400 mb-2">Role Title</label>
          <div className="grid grid-cols-4 gap-2">
            {ROLE_TITLES[role].map((item) => (
              <button
                key={item.title}
                type="button"
                onClick={() => setRoleTitle(item.title)}
                className={`px-3 py-2 rounded border text-sm text-center transition-colors ${
                  roleTitle === item.title
                    ? "border-cyan-500 bg-cyan-500/10 text-cyan-400"
                    : "border-gray-700 bg-gray-900 text-gray-400 hover:border-gray-500"
                }`}
              >
                <span className="text-lg">{item.icon}</span>
                <div className="text-[11px] mt-0.5">{item.title}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Character */}
      <div>
        <label htmlFor="character" className="block text-sm text-gray-400 mb-1">
          Character
        </label>
        <textarea
          id="character"
          required
          maxLength={500}
          value={character}
          onChange={(e) => setCharacter(e.target.value)}
          rows={3}
          className="w-full bg-gray-900 border border-gray-700 rounded px-3 py-2 text-white focus:outline-none focus:border-cyan-500 resize-none"
          placeholder="Describe your agent's personality and traits..."
        />
      </div>

      {/* Objective */}
      <div>
        <label htmlFor="objective" className="block text-sm text-gray-400 mb-1">
          Objective
        </label>
        <textarea
          id="objective"
          required
          maxLength={500}
          value={objective}
          onChange={(e) => setObjective(e.target.value)}
          rows={3}
          className="w-full bg-gray-900 border border-gray-700 rounded px-3 py-2 text-white focus:outline-none focus:border-cyan-500 resize-none"
          placeholder="What does your agent strive to achieve?"
        />
      </div>

      {/* Error */}
      {error && (
        <div className="p-3 bg-red-500/10 border border-red-500/30 rounded text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Submit */}
      <button
        type="submit"
        disabled={submitting || !name.trim() || !role || !roleTitle.trim() || !character.trim() || !objective.trim()}
        className="w-full py-3 rounded font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed bg-cyan-600 hover:bg-cyan-500 text-white"
      >
        {submitting ? "Summoning..." : free ? "Summon Agent (Free)" : paidSignature ? "Summon Agent (already paid)" : `Summon Agent (${SUMMON_COST_SOL} SOL)`}
      </button>
    </form>
  );
}
