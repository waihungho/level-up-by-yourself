import type { FinishResponse, ServerRefusal, SessionResponse, SignInWay, StartResponse } from "./shared";
import { signInMemo, type Pass } from "./shared";

/* The page's side of a sign-in, step by step, without React so tests can run it with a pretend wallet and server. */

export type StepId = "number" | "wallet" | "check" | "keep";
export type FailureCode =
  | ServerRefusal
  | "wallet_closed"
  | "wallet_error"
  | "no_sol"
  | "app_silent"
  | "not_found"
  | "wallet_changed"
  | "offline"
  | "cookie_lost"
  | "page_reloaded";

export class SignInFailure extends Error {
  constructor(
    public code: FailureCode,
    /** What the wallet, the app or the server said, word for word. */
    public detail?: string
  ) {
    super(code);
  }
}

export interface FlowDeps {
  way: SignInWay;
  wallet: string;
  /** The wallet connected right now; the player may change it while the flow runs. */
  walletNow: () => string | null;
  /** Shows the text in the wallet; gives the base58 signature. */
  signText: (text: string) => Promise<string>;
  /** Builds the transaction to the player's own wallet (asks Solana for a blockhash) and returns how to send it. */
  prepareTransaction: (memo: string) => Promise<() => Promise<string>>;
  onStep: (step: StepId, state: "running" | "done" | "failed", ms: number) => void;
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
}

const SEARCH_MS = 60_000;
/** After an odd error the transaction may still have been sent, so look for it, but not for long. */
const SEARCH_AFTER_ERROR_MS = 20_000;
const POLL_MS = 2_000;
const REQUEST_TIMEOUT_MS = 15_000;

export async function runSignIn(deps: FlowDeps): Promise<Pass> {
  const step = async <T>(id: StepId, run: () => Promise<T>): Promise<T> => {
    const from = deps.now();
    deps.onStep(id, "running", 0);
    try {
      const result = await run();
      deps.onStep(id, "done", deps.now() - from);
      return result;
    } catch (e) {
      deps.onStep(id, "failed", deps.now() - from);
      throw e;
    }
  };

  // The secret stays in this function until the last request; only its hash leaves the page before.
  const secret = base64url(crypto.getRandomValues(new Uint8Array(32)));

  const { start, ask } = await step("number", async () => {
    const start = await call<StartResponse>(deps, "/api/sign-in/start", "POST", { wallet: deps.wallet, secretHash: await sha256(secret) });
    if ("error" in start) throw new SignInFailure(start.error, start.detail);
    if (deps.way === "text") return { start, ask: () => deps.signText(start.text) };
    try {
      return { start, ask: await deps.prepareTransaction(signInMemo(start.number)) };
    } catch (e) {
      throw new SignInFailure("rpc_error", messageOf(e));
    }
  });

  // Only a transaction can have been sent although the wallet or the app reported trouble.
  let trouble: SignInFailure | null = null;
  const signature = await step("wallet", async () => {
    try {
      return await beforeEnd(deps, ask(), start.expiresAt);
    } catch (e) {
      const failure = walletFailure(e);
      if (deps.way === "text" || (failure.code !== "app_silent" && failure.code !== "wallet_error")) throw failure;
      trouble = failure;
      return undefined;
    }
  });

  await step("check", async () => {
    if (deps.walletNow() !== deps.wallet) throw new SignInFailure("wallet_changed");
    const proof = { challenge: start.challenge, secret, way: deps.way, signature };
    await finish(deps, proof, trouble);
  });

  return step("keep", async () => {
    const session = await readSession(deps.fetch);
    if (session.pass?.wallet !== deps.wallet) throw new SignInFailure("cookie_lost");
    return session.pass;
  });
}

/** Asks the server until it gives the pass, refuses, or the time to look is over. */
async function finish(deps: FlowDeps, proof: object, trouble: SignInFailure | null): Promise<void> {
  const until = deps.now() + (trouble?.code === "wallet_error" ? SEARCH_AFTER_ERROR_MS : SEARCH_MS);
  for (;;) {
    let last: SignInFailure;
    try {
      const answer = await call<FinishResponse>(deps, "/api/sign-in/finish", "POST", proof);
      if ("status" in answer && answer.status === "ok") return;
      last = "error" in answer ? new SignInFailure(answer.error, answer.detail) : (trouble ?? new SignInFailure("not_found"));
      if ("error" in answer && answer.error !== "rpc_error") throw last;
    } catch (e) {
      if (!(e instanceof SignInFailure) || e.code !== "offline") throw e;
      last = e;
    }
    if (deps.now() >= until) throw last;
    await deps.sleep(POLL_MS);
  }
}

type Refused = { error: ServerRefusal; detail?: string };

async function call<T>(deps: Pick<FlowDeps, "fetch">, path: string, method: string, body?: object): Promise<T | Refused> {
  try {
    const res = await deps.fetch(path, {
      method,
      headers: body && { "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return (await res.json()) as T | Refused;
  } catch (e) {
    throw new SignInFailure("offline", messageOf(e));
  }
}

export async function readSession(fetchFn: typeof fetch): Promise<SessionResponse> {
  const answer = await call<SessionResponse>({ fetch: fetchFn }, "/api/sign-in/session", "GET");
  if ("error" in answer) throw new SignInFailure(answer.error);
  return answer;
}

export async function signOut(fetchFn: typeof fetch): Promise<void> {
  const answer = await call<{ ok: true }>({ fetch: fetchFn }, "/api/sign-in/session", "DELETE");
  if ("error" in answer) throw new SignInFailure(answer.error);
}

/** A wallet that never answers ends with the number. */
function beforeEnd<T>(deps: Pick<FlowDeps, "now">, answer: Promise<T>, expiresAt: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const over = new Promise<never>((_, reject) => {
    // By the page's own clock, which may differ from the server's; never longer than the 5 minutes.
    timer = setTimeout(() => reject(new SignInFailure("number_expired")), Math.min(Math.max(expiresAt - deps.now(), 0), 5 * 60_000));
  });
  return Promise.race([answer, over]).finally(() => clearTimeout(timer));
}

export function walletFailure(e: unknown): SignInFailure {
  if (e instanceof SignInFailure) return e;
  const said = messageOf(e);
  // mobile-bridge.ts gives up after 2 minutes with exactly this text.
  if (said === "Transaction timed out") return new SignInFailure("app_silent");
  if (/insufficient|no record of a prior credit/i.test(said)) return new SignInFailure("no_sol", said);
  if (/cancel|reject|declin|denied|window ?closed/i.test(`${e instanceof Error ? e.name : ""} ${said}`)) return new SignInFailure("wallet_closed", said);
  return new SignInFailure("wallet_error", said);
}

const messageOf = (e: unknown) => ((e instanceof Error && (e.message || e.name)) || String(e)).slice(0, 200);

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function sha256(text: string): Promise<string> {
  return base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));
}
