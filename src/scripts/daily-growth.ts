import { DIMENSIONS, ROLE_WEIGHTS, WEIGHT_VALUES, GROWTH_TIERS } from "@/lib/constants";
import { selectAllPages } from "@/lib/supabase-pages";
import type { RoleCategory } from "@/lib/types";

/** Agents grown at the same time. One by one, the job would not fit the route's 300 s as the game grows. */
const AGENTS_AT_ONCE = 8;

interface AgentRow {
  id: string;
  name: string;
  role: RoleCategory;
  levelup_players: { ability_score: number };
}

// --- Pure functions (testable) ---

export function getGrowthMultiplier(abilityScore: number): number {
  for (const tier of GROWTH_TIERS) {
    if (abilityScore >= tier.minScore && abilityScore < tier.maxScore) {
      return tier.multiplier;
    }
  }
  return 1.0;
}

/** Training Scroll doubles the usual ability-score growth multiplier. */
export function effectiveMultiplier(abilityScore: number, scrollActive: boolean): number {
  return getGrowthMultiplier(abilityScore) * (scrollActive ? 2 : 1);
}

export function calculateGrowth(
  role: RoleCategory,
  multiplier: number
): Record<number, number> {
  const weights = ROLE_WEIGHTS[role];
  const changes: Record<number, number> = {};

  for (const dim of DIMENSIONS) {
    const weight = WEIGHT_VALUES[weights[dim.category]];
    if (Math.random() < weight * 0.4) {
      const growth = (Math.random() * 2 + 0.5) * multiplier * weight;
      changes[dim.id] = Math.round(growth * 10) / 10;
    }
  }

  return changes;
}

/** Supabase errors are plain objects, which would print as "[object Object]". */
function errorMessage(e: unknown): string {
  return (e as { message?: string } | null)?.message ?? String(e);
}

// --- Main function ---

export async function runDailyGrowth() {
  const { createClient } = await import("@supabase/supabase-js");

  // Agent stats are writable only with the service role (migration 017).
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }

  const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const today = new Date().toISOString().split("T")[0];

  // Both reads are paged (a response stops at 1000 rows) and ordered by the unique id. If either
  // fails the job stops here: without today's full log, a second run would grow agents twice.
  const agentRows = await selectAllPages<AgentRow>((from, to) =>
    supabase
      .from("levelup_agents")
      .select("id, name, role, levelup_players!inner(ability_score)")
      .order("id")
      .range(from, to)
      .overrideTypes<AgentRow[], { merge: false }>()
  ).catch((e) => {
    throw new Error(`Failed to fetch agents: ${errorMessage(e)}`);
  });
  // A summon between two pages shifts the rows, so the same agent can arrive twice.
  const agents = [...new Map(agentRows.map((a) => [a.id, a])).values()];

  if (!agents.length) {
    console.log("No agents to process.");
    return;
  }

  // Find agents already grown today
  const existingLogs = await selectAllPages<{ agent_id: string }>((from, to) =>
    supabase.from("levelup_growth_logs").select("agent_id").eq("date", today).order("id").range(from, to)
  ).catch((e) => {
    throw new Error(`Failed to fetch today's growth logs: ${errorMessage(e)}`);
  });
  const alreadyGrown = new Set(existingLogs.map((r) => r.agent_id));

  // Agents with an active Training Scroll grow twice as fast (needs the service-role key; skipped if missing).
  const { getAllActiveGrowthBuffs } = await import("@/lib/shop/shop-db");
  const scrolled = await getAllActiveGrowthBuffs().catch((e) => {
    console.error("Could not load Training Scroll buffs:", e);
    return new Set<string>();
  });

  console.log(`Processing ${agents.length} agents (${alreadyGrown.size} already done today)...`);

  let grown = 0;
  let skipped = 0;
  let failures = 0;

  async function growAgent(agent: AgentRow): Promise<void> {
    if (alreadyGrown.has(agent.id)) {
      skipped++;
      return;
    }

    const multiplier = effectiveMultiplier(agent.levelup_players.ability_score, scrolled.has(agent.id));
    const changes = calculateGrowth(agent.role, multiplier);

    if (Object.keys(changes).length === 0) {
      console.log(`  ${agent.name}: no growth today`);
      skipped++;
      return;
    }

    // Update dimensions (an error here used to be ignored, so a permissions problem grew nothing silently)
    const results = await Promise.all(
      Object.entries(changes).map(([dimId, delta]) =>
        supabase.rpc("levelup_increment_dimension", { p_agent_id: agent.id, p_dimension_id: Number(dimId), p_delta: delta })
      )
    );
    const failed = results.find((r) => r.error);
    if (failed) {
      console.error(`  ${agent.name}: failed to apply growth -`, failed.error?.message);
      failures++;
      return;
    }

    // Log growth
    const { error: logError } = await supabase.from("levelup_growth_logs").insert({
      agent_id: agent.id,
      date: today,
      dimension_changes: changes,
      narrative: null,
    });

    if (logError) {
      console.error(`  ${agent.name}: failed to save log -`, logError.message);
      failures++;
      return;
    }

    const dimSummary = Object.entries(changes)
      .map(([id, delta]) => {
        const dim = DIMENSIONS.find((d) => d.id === Number(id));
        return `${dim?.name} +${delta}`;
      })
      .join(", ");
    console.log(`  ✓ ${agent.name}: ${dimSummary}`);
    grown++;
  }

  // Each worker takes the next agent from the shared queue; a fault with one agent never stops the others.
  const queue = agents.values();
  async function worker(): Promise<void> {
    for (const agent of queue) {
      try {
        await growAgent(agent);
      } catch (e) {
        failures++;
        console.error(`  ${agent.name}: failed -`, errorMessage(e));
      }
    }
  }
  await Promise.all(Array.from({ length: AGENTS_AT_ONCE }, worker));

  console.log(`\nDone. ${grown} grown, ${skipped} skipped, ${failures} failed.`);
}

// Run if called directly
const isMainModule =
  typeof process !== "undefined" &&
  process.argv[1] &&
  (process.argv[1].endsWith("daily-growth.ts") ||
    process.argv[1].endsWith("daily-growth.js"));

if (isMainModule) {
  runDailyGrowth()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
