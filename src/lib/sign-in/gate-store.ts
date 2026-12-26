import { after } from "next/server";
import { getAdminSupabase } from "@/lib/supabase-admin";
import type { Position, SavingRoute, Step } from "./steps";

/*
 * Server only: what walletFor() keeps in the database (migration 020). The game must go on when the
 * database is slow, away, or the tables are not there yet, so every question to it is short and has an
 * answer without it.
 */

const FRESH_MS = 20_000;
/** An older position is not used while the new one is read; the request waits for it. */
const USABLE_MS = 10 * 60_000;
const DB_TIMEOUT_MS = 1_000;

type Client = NonNullable<ReturnType<typeof getAdminSupabase>>;

/** Runs after the answer was sent. Outside a request (tests) it just runs. */
function later(task: () => Promise<void>): void {
  try {
    after(task);
  } catch {
    void task();
  }
}

const quick = () => AbortSignal.timeout(DB_TIMEOUT_MS);
const complain = (what: string, e: unknown) => console.warn(`[sign-in] ${what}`, e instanceof Error ? e.message : (e as { message?: string })?.message ?? e);

// ---------- The switch ----------

let positions: Partial<Record<Step, Position>> = {};
let readAt = -Infinity;
let reading: Promise<void> | null = null;

async function readSwitch(sb: Client): Promise<void> {
  try {
    const { data, error } = await sb.from("levelup_sign_in_switch").select("step, position").abortSignal(quick());
    if (error) throw error;
    positions = Object.fromEntries((data as { step: Step; position: Position }[]).map((r) => [r.step, r.position]));
  } catch (e) {
    // The last known position stays.
    complain("switch", e);
  }
  readAt = Date.now();
}

/** Asks the database at most every 20 seconds, also when it does not answer. */
export async function positionOf(step: Step): Promise<Position> {
  const sb = getAdminSupabase();
  if (!sb) return "count";
  const age = Date.now() - readAt;
  if (age >= FRESH_MS) {
    const read = (reading ??= readSwitch(sb).finally(() => (reading = null)));
    if (age >= USABLE_MS) await read;
    else later(() => read);
  }
  return positions[step] ?? "count";
}

// ---------- Wallets that signed in once ----------

export interface SignedInWallet {
  /** Passes given before this moment (ms) do not count. */
  passesFrom: number;
}

const WALLETS_KEPT = 500;
const wallets = new Map<string, { at: number; row: SignedInWallet | null }>();

/** The wallet's row, or null when it never signed in. Throws when the database cannot say. */
export async function signedInWallet(wallet: string): Promise<SignedInWallet | null> {
  const kept = wallets.get(wallet);
  if (kept && Date.now() - kept.at < FRESH_MS) return kept.row;
  const sb = getAdminSupabase();
  if (!sb) return null;
  const { data, error } = await sb.from("levelup_sign_in_wallets").select("passes_from").eq("wallet", wallet).abortSignal(quick()).maybeSingle();
  if (error) throw error;
  const row = data ? { passesFrom: data.passes_from ? Date.parse(data.passes_from as string) : 0 } : null;
  if (wallets.size >= WALLETS_KEPT) wallets.clear();
  wallets.set(wallet, { at: Date.now(), row });
  return row;
}

/** Notes, after the answer, that this wallet has signed in. Signing in works even when this fails. */
export function rememberSignIn(wallet: string): void {
  const sb = getAdminSupabase();
  if (!sb) return;
  later(async () => {
    try {
      const { error } = await sb.from("levelup_sign_in_wallets").upsert({ wallet }, { onConflict: "wallet", ignoreDuplicates: true }).abortSignal(quick());
      if (error) throw error;
      wallets.delete(wallet);
    } catch (e) {
      complain("wallet", e);
    }
  });
}

// ---------- Counts ----------

export type PassKind = "own_pass" | "no_pass" | "other_wallet" | "bad_pass";
type CountRow = { route: SavingRoute } & Partial<Record<PassKind | "refused", number>>;

let waiting = new Map<SavingRoute, CountRow>();
let sending = false;

/** Adds one to today's row, after the answer. While one bundle is on its way, the next one collects. */
export function countRequest(route: SavingRoute, kind: PassKind, refused: boolean): void {
  const sb = getAdminSupabase();
  if (!sb) return;
  const row = waiting.get(route) ?? { route };
  row[kind] = (row[kind] ?? 0) + 1;
  if (refused) row.refused = (row.refused ?? 0) + 1;
  waiting.set(route, row);
  later(() => sendCounts(sb));
}

async function sendCounts(sb: Client): Promise<void> {
  if (sending) return;
  sending = true;
  try {
    while (waiting.size) {
      const rows = [...waiting.values()];
      waiting = new Map();
      const { error } = await sb.rpc("levelup_sign_in_count", { p_rows: rows }).abortSignal(quick());
      if (error) throw error;
    }
  } catch (e) {
    // These counts are lost; nothing else is.
    complain("count", e);
  } finally {
    sending = false;
  }
}

/** Tests only: a server that has just started. */
export function forgetEverything(): void {
  positions = {};
  readAt = -Infinity;
  reading = null;
  wallets.clear();
  waiting = new Map();
  sending = false;
}
