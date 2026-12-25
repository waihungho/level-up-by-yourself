// @vitest-environment node
import { Keypair } from "@solana/web3.js";
import bs58 from "bs58";
import nacl from "tweetnacl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Chain, SignInTx } from "../chain";
import { CLOCK_SLACK_MS } from "../chain";
import { finishSignIn, startSignIn, type SignInDeps } from "../service";
import { NUMBER_TTL_MS, PASS_TTL_MS, signInMemo, type StartResponse } from "../shared";
import { issuePass, readPass, sha256 } from "../tokens";

const SERVER_SECRET = "made-up-server-secret-for-tests-only-0001";
const SITE = "game.test";
const SYSTEM = "11111111111111111111111111111111";
const MEMO = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
const FEES = "ComputeBudget111111111111111111111111111111";

const player = Keypair.generate();
const stranger = Keypair.generate();
const wallet = player.publicKey.toBase58();
const other = stranger.publicKey.toBase58();
const pageSecret = "page-secret-that-never-leaves-the-page";
const txSignature = bs58.encode(new Uint8Array(64).fill(7));

let now: number;
let onChain: Record<string, SignInTx>;
let recent: Array<{ signature: string; memo: string | null }>;
let chain: Chain & { transaction: ReturnType<typeof vi.fn>; recent: ReturnType<typeof vi.fn> };
let deps: SignInDeps;

beforeEach(() => {
  now = Date.UTC(2026, 11, 26, 12);
  onChain = {};
  recent = [];
  chain = { transaction: vi.fn(async (s: string) => onChain[s] ?? null), recent: vi.fn(async () => recent) };
  deps = { secret: SERVER_SECRET, chain, now: () => now };
});

function start(secret = pageSecret, who = wallet): StartResponse {
  const r = startSignIn(deps, { wallet: who, secretHash: sha256(secret) }, SITE);
  if ("error" in r) throw new Error(r.error);
  return r;
}

const transfer = (source = wallet, destination = wallet) => ({ programId: SYSTEM, parsed: { type: "transfer", info: { source, destination, lamports: 1 } } });
const memo = (text: string) => ({ programId: MEMO, parsed: text });

function tx(number: string, change: Partial<{ signers: string[]; instructions: SignInTx["transaction"]["message"]["instructions"]; blockTime: number | null; err: unknown }> = {}): SignInTx {
  return {
    blockTime: change.blockTime === undefined ? Math.floor(now / 1000) : change.blockTime,
    meta: { err: change.err ?? null },
    transaction: {
      message: {
        accountKeys: [...(change.signers ?? [wallet]).map((pubkey) => ({ pubkey, signer: true })), { pubkey: SYSTEM, signer: false }],
        instructions: change.instructions ?? [transfer(), memo(signInMemo(number))],
      },
    },
  };
}

const finishTx = (s: StartResponse, extra: object = {}) => finishSignIn(deps, { challenge: s.challenge, secret: pageSecret, way: "transaction", signature: txSignature, ...extra });
const signText = (text: string, by = player) => bs58.encode(nacl.sign.detached(new TextEncoder().encode(text), by.secretKey));

describe("sign in with a signed text", () => {
  it("names the game, the site, the address, the number and the time", () => {
    const s = start();
    for (const part of ["Level Up By Yourself", SITE, wallet, s.number, "2026-12-26T12:00:00.000Z"]) expect(s.text).toContain(part);
  });

  it("gives a 30-day pass for the wallet's own signature, without asking Solana", async () => {
    const s = start();
    const r = await finishSignIn(deps, { challenge: s.challenge, secret: pageSecret, way: "text", signature: signText(s.text) });
    expect(r.response).toEqual({ status: "ok", pass: { wallet, until: now + PASS_TTL_MS } });
    expect(readPass(SERVER_SECRET, r.passToken, now)).toEqual({ wallet, until: now + PASS_TTL_MS });
    expect(chain.transaction).not.toHaveBeenCalled();
  });

  it("refuses another wallet's signature, another text, a missing or unreadable signature", async () => {
    const s = start();
    for (const signature of [signText(s.text, stranger), signText(`${s.text}!`), undefined, "", "0OIl", "abc"]) {
      const r = await finishSignIn(deps, { challenge: s.challenge, secret: pageSecret, way: "text", signature });
      expect(r).toEqual({ response: { error: "text_wrong_wallet", detail: undefined } });
    }
  });

  it("refuses the right signature without the page's secret", async () => {
    const s = start();
    const r = await finishSignIn(deps, { challenge: s.challenge, secret: "guess", way: "text", signature: signText(s.text) });
    expect(r.response).toMatchObject({ error: "wrong_secret" });
  });
});

describe("sign in with a transaction", () => {
  it("gives the pass for the player's own confirmed transaction", async () => {
    const s = start();
    onChain[txSignature] = tx(s.number);
    const r = await finishTx(s);
    expect(r.response).toEqual({ status: "ok", pass: { wallet, until: now + PASS_TTL_MS } });
    expect(readPass(SERVER_SECRET, r.passToken, now)?.wallet).toBe(wallet);
  });

  it("the memo is public: who reads it on the chain gets no pass", async () => {
    const s = start();
    onChain[txSignature] = tx(s.number);
    // With the whole challenge but not the secret; the hash and the memo do not help either.
    for (const secret of ["guess", s.number, signInMemo(s.number), sha256(pageSecret)]) {
      const r = await finishTx(s, { secret });
      expect(r).toEqual({ response: { error: "wrong_secret", detail: undefined } });
    }
    // With a challenge of their own for the player's wallet, pointing at the player's transaction.
    const theirs = start("strangers-secret");
    expect((await finishTx(theirs, { secret: "strangers-secret" })).response).toMatchObject({ error: "tx_wrong_memo" });
    expect(chain.transaction).toHaveBeenCalledTimes(1);
  });

  it("the memo shows neither the secret nor its hash nor the challenge", () => {
    const s = start();
    const text = signInMemo(s.number);
    expect(text).toMatch(/^levelup:signin:[\w-]{43}$/);
    for (const hidden of [pageSecret, sha256(pageSecret), s.challenge]) expect(text).not.toContain(hidden);
  });

  it("two numbers are never the same, also for the same wallet, secret and second", () => {
    expect(start().number).not.toBe(start().number);
  });

  it("ends after 5 minutes", async () => {
    const s = start();
    onChain[txSignature] = tx(s.number);
    now += NUMBER_TTL_MS - 1;
    expect((await finishTx(s)).response).toMatchObject({ status: "ok" });
    now += 1;
    expect(await finishTx(s)).toEqual({ response: { error: "number_expired", detail: undefined } });
  });

  it("refuses a number that was changed, made longer, bound to another wallet, or signed by somebody else", async () => {
    const s = start();
    const [body, mac] = s.challenge.split(".");
    const payload = JSON.parse(Buffer.from(body, "base64url").toString());
    const forge = (change: object) => `${Buffer.from(JSON.stringify({ ...payload, ...change })).toString("base64url")}.${mac}`;
    const foreign = startSignIn({ ...deps, secret: "another-server-secret-that-is-long-enough" }, { wallet, secretHash: sha256(pageSecret) }, SITE) as StartResponse;
    for (const challenge of [forge({ expiresAt: payload.expiresAt + 1 }), forge({ wallet: other }), forge({ secretHash: sha256("x") }), foreign.challenge, body, `${body}.`, `${s.challenge}.x`, "x"]) {
      expect((await finishTx(s, { challenge })).response).toMatchObject({ error: "number_invalid" });
    }
  });

  it("refuses a transaction another wallet signed, or signed as well", async () => {
    const s = start();
    for (const signers of [[other], [other, wallet], [wallet, other], []]) {
      onChain[txSignature] = tx(s.number, { signers });
      expect((await finishTx(s)).response).toMatchObject({ error: "tx_wrong_wallet" });
    }
  });

  it("refuses a failed transaction and one older than the number", async () => {
    const s = start();
    onChain[txSignature] = tx(s.number, { err: { InstructionError: [0, "x"] } });
    expect((await finishTx(s)).response).toMatchObject({ error: "tx_failed" });
    onChain[txSignature] = tx(s.number, { blockTime: (now - CLOCK_SLACK_MS) / 1000 - 1 });
    expect((await finishTx(s)).response).toMatchObject({ error: "tx_too_old" });
  });

  it("refuses any memo that is not exactly ours", async () => {
    const s = start();
    const exact = signInMemo(s.number);
    const lists = [[transfer()], [transfer(), memo(`${exact} `)], [transfer(), memo("levelup:gems:starter")], [transfer(), memo(exact), memo("levelup:gems:starter")], [transfer(), memo(exact), memo(exact)]];
    for (const instructions of lists) {
      onChain[txSignature] = tx(s.number, { instructions });
      expect((await finishTx(s)).response).toMatchObject({ error: "tx_wrong_memo" });
    }
  });

  it("allows fee settings, and nothing else beside the transfer to itself", async () => {
    const s = start();
    const m = memo(signInMemo(s.number));
    onChain[txSignature] = tx(s.number, { instructions: [{ programId: FEES }, { programId: FEES }, transfer(), m] });
    expect((await finishTx(s)).response).toMatchObject({ status: "ok" });

    const token = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
    const bad = [
      [transfer(wallet, other), m],
      [transfer(), transfer(wallet, other), m],
      [transfer(), transfer(), m],
      [transfer(), m, { programId: token, parsed: { type: "transfer", info: {} } }],
      [{ programId: SYSTEM, parsed: { type: "createAccount", info: { source: wallet } } }, m],
      [m],
    ];
    for (const instructions of bad) {
      onChain[txSignature] = tx(s.number, { instructions });
      expect((await finishTx(s)).response).toMatchObject({ error: "tx_extra" });
    }
    onChain[txSignature] = tx(s.number, { instructions: bad[3] });
    expect((await finishTx(s)).response).toMatchObject({ detail: token });
  });

  it("waits while Solana does not show it, or shows no time for it yet", async () => {
    const s = start();
    expect(await finishTx(s)).toEqual({ response: { status: "pending" } });
    onChain[txSignature] = tx(s.number, { blockTime: null });
    expect(await finishTx(s)).toEqual({ response: { status: "pending" } });
  });

  it("finds the transaction by its memo when the app sent nothing back, and checks it just as strictly", async () => {
    const s = start();
    for (const signature of [undefined, "", "not-a-signature"]) expect(await finishTx(s, { signature })).toEqual({ response: { status: "pending" } });
    recent = [{ signature: "x", memo: null }, { signature: txSignature, memo: `[58] ${signInMemo(s.number)}` }];
    onChain[txSignature] = tx(s.number);
    expect((await finishTx(s, { signature: undefined })).response).toMatchObject({ status: "ok" });
    onChain[txSignature] = tx(s.number, { signers: [other] });
    expect((await finishTx(s, { signature: undefined })).response).toMatchObject({ error: "tx_wrong_wallet" });
  });

  it("says so when Solana cannot be asked", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    chain.transaction.mockRejectedValue(new Error("429"));
    expect((await finishTx(start())).response).toMatchObject({ error: "rpc_error" });
  });
});

describe("the pass", () => {
  it("cannot be changed, made longer or moved to another wallet", () => {
    const { token } = issuePass(SERVER_SECRET, wallet, now);
    const [body, mac] = token.split(".");
    const payload = JSON.parse(Buffer.from(body, "base64url").toString());
    const forge = (change: object) => `${Buffer.from(JSON.stringify({ ...payload, ...change })).toString("base64url")}.${mac}`;
    expect(readPass(SERVER_SECRET, forge({}), now)).not.toBeNull();
    for (const bad of [forge({ until: payload.until + 1 }), forge({ wallet: other }), body, `${body}.`, `.${mac}`, "", undefined, `${token}x`]) {
      expect(readPass(SERVER_SECRET, bad, now)).toBeNull();
    }
    expect(readPass("another-server-secret-that-is-long-enough", token, now)).toBeNull();
  });

  it("is over after 30 days", () => {
    const { token } = issuePass(SERVER_SECRET, wallet, now);
    expect(readPass(SERVER_SECRET, token, now + PASS_TTL_MS - 1)).not.toBeNull();
    expect(readPass(SERVER_SECRET, token, now + PASS_TTL_MS)).toBeNull();
  });

  it("a number is not a pass and a pass is not a number", async () => {
    const s = start();
    expect(readPass(SERVER_SECRET, s.challenge, now)).toBeNull();
    expect((await finishTx(s, { challenge: issuePass(SERVER_SECRET, wallet, now).token })).response).toMatchObject({ error: "number_invalid" });
  });
});

describe("bad requests and a missing setting", () => {
  it("does nothing without the server secret", async () => {
    const s = start();
    deps.secret = null;
    expect(startSignIn(deps, { wallet, secretHash: sha256("x") }, SITE)).toEqual({ error: "not_set_up" });
    expect((await finishTx(s)).response).toMatchObject({ error: "not_set_up" });
  });

  it("refuses what is not a wallet, not a hash or not a text", async () => {
    for (const body of [{}, { wallet }, { wallet: "abc", secretHash: sha256("x") }, { wallet: 5, secretHash: sha256("x") }, { wallet, secretHash: "short" }]) {
      expect(startSignIn(deps, body, SITE)).toEqual({ error: "bad_request" });
    }
    const s = start();
    for (const extra of [{ way: "magic" }, { secret: 1 }, { challenge: undefined }, { signature: 5 }, { secret: "x".repeat(3000) }]) {
      expect((await finishTx(s, extra)).response).toMatchObject({ error: "bad_request" });
    }
  });
});
