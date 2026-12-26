import { detectCherryHost } from "@/lib/cherry/env";
import { passHeaders } from "./cherry-pass";
import type { Pass, SessionResponse } from "./shared";
import { SIGN_IN_ERROR, type Step } from "./steps";

/*
 * The page's side of "sign in at the first thing that saves". Every page loads this file, so it is small:
 * the question itself and the wallet part come later, with SignInSheet.
 */

/** What the player is about to do; the question says why it needs a sign-in and what goes on by itself. */
export interface Ask {
  step: Step;
  about: "buy" | "squad" | "fight" | "other";
  /** Names the action, as on its button. */
  label: string;
}

/** "ask": no pass here. "over": this wallet's month is over. "other": the pass is for another wallet. */
export type Reason = { why: "ask" | "over" } | { why: "other"; signedIn: string };

export type Question = Reason & {
  wallet: string;
  /** Missing when the player pressed "Sign in" on Home. */
  ask?: Ask;
  /** The steps that wait for the sign-in. When this action's step is not in it, "Not now" lets it go on. */
  waits: Step[];
  answer: (answer: Answer) => void;
};

/** "gone": the player left the page. "unavailable": the question could not be shown. */
export type Answer = "signed" | "later" | "gone" | "unavailable";

// ---------- What the server said about this browser ----------

const SESSION_TIMEOUT_MS = 3_000;
let session: { wallet: string; answer: Promise<SessionResponse | null> } | null = null;
const listeners = new Set<() => void>();

/** Who is signed in here. Asked once per wallet and page load; null when the server did not say. */
export function sessionFor(wallet: string): Promise<SessionResponse | null> {
  if (session?.wallet === wallet) return session.answer;
  // Without AbortSignal.timeout (Android browsers before 2022) it waits longer, but saving still works.
  const signal = AbortSignal.timeout?.(SESSION_TIMEOUT_MS);
  const answer = fetch(`/api/sign-in/session?wallet=${encodeURIComponent(wallet)}`, { cache: "no-store", signal })
    .then((res) => (res.ok ? (res.json() as Promise<SessionResponse>) : null))
    .catch(() => null)
    .then((found) => {
      if (!found && session?.answer === answer) session = null;
      return found;
    });
  session = { wallet, answer };
  return answer;
}

/** After signing in or out: the next sessionFor() asks the server again. */
export function forgetSession(): void {
  session = null;
  for (const listener of listeners) listener();
}

export function onSessionChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

// ---------- What this browser remembers itself: no secrets, only for the right words ----------

const MEMORY_KEY = "levelup:sign-in";
interface Memory {
  /** The last sign-in here, to tell "your month is over" from "never signed in". */
  last?: Pass;
  /** The day the player said "Not now". */
  later?: string;
}
let memory: Memory | null = null;

function recall(): Memory {
  if (memory) return memory;
  try {
    memory = JSON.parse(localStorage.getItem(MEMORY_KEY) ?? "{}") as Memory;
  } catch {
    memory = {};
  }
  return memory;
}

function remember(change: Memory): void {
  memory = { ...recall(), ...change };
  try {
    localStorage.setItem(MEMORY_KEY, JSON.stringify(memory));
  } catch {
    // Storage may be blocked; then it lasts as long as the page.
  }
}

/** The player's own day, not the game's: "tomorrow" is what they expect. */
const today = () => new Date().toDateString();

export function rememberPass(pass: Pass | null): void {
  remember({ last: pass ?? undefined, later: undefined });
  forgetSession();
}

// ---------- The question ----------

let show: ((question: Question) => void) | null = null;
let open: Promise<Answer> | null = null;

/** SignInHost, which is on every page, shows the questions. */
export function showQuestionsWith(host: (question: Question) => void): () => void {
  show = host;
  return () => {
    if (show === host) show = null;
  };
}

/** One question at a time: a second action waits for the same answer. */
function question(q: Omit<Question, "answer" | "why"> & Reason): Promise<Answer> {
  const host = show;
  if (!host) return Promise.resolve("unavailable");
  open ??= new Promise<Answer>((answer) => host({ ...q, answer })).finally(() => (open = null));
  return open;
}

function reasonFor(wallet: string, pass: Pass | null): Reason {
  if (pass && pass.wallet !== wallet) return { why: "other", signedIn: pass.wallet };
  const { last } = recall();
  return { why: last?.wallet === wallet && last.until <= Date.now() ? "over" : "ask" };
}

/** May the action go on? `refused`: the server has just said no. */
async function mayGoOn(wallet: string, ask: Ask, refused: boolean): Promise<boolean> {
  const now = await sessionFor(wallet);
  // Not set up, or no answer: as before.
  if (!now?.ready) return !refused;
  const signedIn = now.pass?.wallet === wallet && now.pass.until > Date.now();
  if (signedIn && !refused) return true;
  const waits = refused && !now.refuses.includes(ask.step) ? [...now.refuses, ask.step] : now.refuses;
  const mustWait = waits.includes(ask.step);
  if (!mustWait && recall().later === today()) return true;
  const answer = await question({ wallet, ask, waits, ...reasonFor(wallet, now.pass) });
  if (answer === "later") remember({ later: today() });
  return answer === "signed" || (answer !== "gone" && !mustWait);
}

/** The "Sign in" button on Home. */
export async function signInNow(wallet: string): Promise<void> {
  const now = await sessionFor(wallet);
  await question({ wallet, waits: now?.refuses ?? [], ...reasonFor(wallet, now?.pass ?? null) });
}

const isRefusal = async (res: Response) => res.status === 401 && ((await res.clone().json().catch(() => null)) as { error?: string } | null)?.error === SIGN_IN_ERROR;

/**
 * fetch() for a request that saves something for `wallet`. With `ask` the player may first be asked to
 * sign in; then the request goes on by itself. Without `ask` (things that run by themselves, running
 * fights, payments already made) nobody is asked. When the player has to sign in and does not, the
 * answer is the server's refusal: 401, `sign_in`.
 */
export async function savingFetch(wallet: string, url: string, init: RequestInit, ask?: Ask): Promise<Response> {
  const send = async () => fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(await passHeaders(wallet)) } });
  // Cherry's proof is all there is in its frame; a sign-in of ours would not be kept there.
  if (!ask || detectCherryHost()) return send();
  if (!(await mayGoOn(wallet, ask, false))) return new Response(JSON.stringify({ error: SIGN_IN_ERROR }), { status: 401 });
  const res = await send();
  if (!(await isRefusal(res))) return res;
  // The switch was moved, or the pass was ended, since the page asked.
  forgetSession();
  return (await mayGoOn(wallet, ask, true)) ? send() : res;
}

/** For the places that show an error next to their button. */
export const SIGN_IN_FIRST = "Please sign in first. Nothing was changed.";
