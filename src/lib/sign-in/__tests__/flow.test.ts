// @vitest-environment node
import { Keypair, SystemProgram } from "@solana/web3.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runSignIn, SignInFailure, walletFailure, type FlowDeps } from "../flow";
import { FAILURES } from "../messages";
import { PASS_TTL_MS } from "../shared";
import { buildSignInTransaction } from "../transaction";

const wallet = Keypair.generate().publicKey.toBase58();
const pass = { wallet, until: PASS_TTL_MS };
const started = () => ({ challenge: "challenge", number: "NUMBER", text: "text" });

let now: number;
let sent: Array<{ path: string; method: string; body: Record<string, unknown> }>;
let finishAnswers: object[];
let session: object;

beforeEach(() => {
  now = 1_000_000;
  sent = [];
  finishAnswers = [{ status: "ok", pass }];
  session = { ready: true, pass };
});

const server = vi.fn(async function (this: unknown, path: string, init: RequestInit) {
  if (this !== undefined) throw new TypeError("Illegal invocation"); // as browsers do
  sent.push({ path, method: init.method!, body: init.body ? JSON.parse(init.body as string) : {} });
  if (path.endsWith("/start")) return Response.json(started());
  if (path.endsWith("/finish")) return Response.json(finishAnswers.length > 1 ? finishAnswers.shift() : finishAnswers[0]);
  return Response.json(session);
});

function deps(change: Partial<FlowDeps> = {}): FlowDeps {
  return {
    way: "transaction",
    wallet,
    walletNow: () => wallet,
    signText: async () => "text-signature",
    prepareTransaction: async () => async () => "tx-signature",
    onStep: vi.fn(),
    fetch: server as unknown as typeof fetch,
    sleep: async (ms) => void (now += ms),
    now: () => now,
    ...change,
  };
}

const failure = (d: FlowDeps) => runSignIn(d).then(() => null, (e) => e as SignInFailure);
const finishes = () => sent.filter((s) => s.path.endsWith("/finish"));

describe("runSignIn", () => {
  it("sends only the hash of the secret first, puts only the number in the memo, and gives the secret last", async () => {
    const prepareTransaction = vi.fn(async () => async () => "tx-signature");
    expect(await runSignIn(deps({ prepareTransaction }))).toEqual(pass);
    const secret = finishes()[0].body.secret as string;
    expect(secret).toMatch(/^[\w-]{43}$/);
    expect(Object.keys(sent[0].body).sort()).toEqual(["secretHash", "wallet"]);
    expect(JSON.stringify(sent[0].body)).not.toContain(secret);
    expect(prepareTransaction).toHaveBeenCalledWith("levelup:signin:NUMBER");
  });

  it("uses a new secret every time", async () => {
    await runSignIn(deps());
    await runSignIn(deps());
    expect(finishes()[0].body.secret).not.toBe(finishes()[1].body.secret);
  });

  it("signs the text and never builds a transaction where the wallet can do that", async () => {
    const prepareTransaction = vi.fn();
    await runSignIn(deps({ way: "text", prepareTransaction }));
    expect(prepareTransaction).not.toHaveBeenCalled();
    expect(finishes()[0].body).toMatchObject({ way: "text", signature: "text-signature" });
  });

  it("asks again while Solana does not show it, and gives up after 60 seconds", async () => {
    finishAnswers = [{ status: "pending" }, { error: "rpc_error" }, { status: "ok", pass }];
    expect(await runSignIn(deps())).toEqual(pass);
    finishAnswers = [{ status: "pending" }];
    const from = now;
    expect(await failure(deps())).toMatchObject({ code: "not_found" });
    expect(now - from).toBe(60_000);
  });

  it("stops at once when the server refuses", async () => {
    finishAnswers = [{ error: "tx_extra", detail: "Program" }];
    expect(await failure(deps())).toMatchObject({ code: "tx_extra", detail: "Program" });
    expect(finishes()).toHaveLength(1);
  });

  it("still looks on Solana when the app sent nothing back", async () => {
    const silent = async () => async () => Promise.reject(new Error("Transaction timed out"));
    expect(await runSignIn(deps({ prepareTransaction: silent }))).toEqual(pass);
    expect(finishes()[0].body).not.toHaveProperty("signature");
    finishAnswers = [{ status: "pending" }];
    expect(await failure(deps({ prepareTransaction: silent }))).toMatchObject({ code: "app_silent" });
  });

  it("asks the server for nothing more when the player closed the wallet", async () => {
    const closed = async () => async () => Promise.reject(new Error("Transaction cancelled"));
    expect(await failure(deps({ prepareTransaction: closed }))).toMatchObject({ code: "wallet_closed" });
    expect(finishes()).toHaveLength(0);
  });

  it("notices a changed wallet and a lost cookie", async () => {
    expect(await failure(deps({ walletNow: () => "other" }))).toMatchObject({ code: "wallet_changed" });
    expect(finishes()).toHaveLength(0);
    session = { ready: true, pass: null };
    expect(await failure(deps())).toMatchObject({ code: "cookie_lost" });
    session = { ready: true, pass: { ...pass, wallet: "other" } };
    expect(await failure(deps())).toMatchObject({ code: "cookie_lost" });
  });

  it("a wallet that never answers ends with the number", async () => {
    // The clock is taken over once the wallet is open: before that, real hashing is awaited.
    const open = vi.fn(() => {
      vi.useFakeTimers();
      return new Promise<string>(() => {});
    });
    const result = failure(deps({ way: "text", signText: open }));
    while (!open.mock.calls.length) await new Promise((r) => setImmediate(r));
    await vi.advanceTimersByTimeAsync(300_000);
    expect(await result).toMatchObject({ code: "number_expired" });
    vi.useRealTimers();
  });

  it("reports every step with the time it took", async () => {
    const onStep = vi.fn();
    await runSignIn(deps({ onStep, signText: async () => ((now += 1500), "s"), way: "text" }));
    expect(onStep.mock.calls.filter((c) => c[1] === "done")).toEqual([["number", "done", 0], ["wallet", "done", 1500], ["check", "done", 0], ["keep", "done", 0]]);
  });
});

describe("walletFailure", () => {
  it.each([
    ["Transaction cancelled", "wallet_closed"],
    ["User rejected the request.", "wallet_closed"],
    ["Insufficient SOL balance", "no_sol"],
    ["Transaction timed out", "app_silent"],
    ["Socket closed", "wallet_error"],
  ])("%s → %s", (said, code) => expect(walletFailure(new Error(said)).code).toBe(code));

  it("every failure is one sentence", () => {
    for (const text of Object.values(FAILURES)) expect(text).toMatch(/^[A-Z].*\.$/);
  });
});

it("the transaction moves nothing away from the wallet and carries the memo", async () => {
  const tx = await buildSignInTransaction({ getLatestBlockhash: async () => ({ blockhash: "11111111111111111111111111111111", lastValidBlockHeight: 1 }) }, wallet, "levelup:signin:x");
  expect(tx.feePayer?.toBase58()).toBe(wallet);
  expect(tx.instructions).toHaveLength(2);
  expect(tx.instructions[0].programId).toEqual(SystemProgram.programId);
  expect(tx.instructions[0].keys.map((k) => k.pubkey.toBase58())).toEqual([wallet, wallet]);
  expect(tx.instructions[1].data.toString()).toBe("levelup:signin:x");
});
