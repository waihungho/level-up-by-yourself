import nacl from "tweetnacl";
import bs58 from "bs58";
import { findSignInTx, type Chain } from "./chain";
import { signInMemo, signInText, type FinishResponse, type Pass, type ServerRefusal, type StartResponse } from "./shared";
import { issueChallenge, issuePass, numberOf, readChallenge, sameText, sha256 } from "./tokens";

/* Server only: the two steps of a sign-in, without HTTP, so tests can run them with made-up wallets. */

export interface SignInDeps {
  secret: string | null;
  chain: Chain;
  now: () => number;
}

export type Refused = { error: ServerRefusal; detail?: string };

function publicKeyBytes(wallet: unknown): Uint8Array | null {
  if (typeof wallet !== "string" || wallet.length > 44) return null;
  try {
    const bytes = bs58.decode(wallet);
    return bytes.length === 32 ? bytes : null;
  } catch {
    return null;
  }
}

/** Longest text accepted from the page; a challenge is about 400 letters. */
const MAX_FIELD = 2000;
const isText = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= MAX_FIELD;

export function startSignIn(deps: SignInDeps, body: { wallet?: unknown; secretHash?: unknown }, site: string): StartResponse | Refused {
  if (!deps.secret) return { error: "not_set_up" };
  const { wallet, secretHash } = body;
  if (!publicKeyBytes(wallet) || typeof secretHash !== "string" || !/^[\w-]{43}$/.test(secretHash)) return { error: "bad_request" };
  const { token, challenge } = issueChallenge(deps.secret, { wallet: wallet as string, secretHash, site, now: deps.now() });
  const number = numberOf(token);
  return { challenge: token, number, text: signInText({ ...challenge, number }), expiresAt: challenge.expiresAt };
}

export interface FinishBody {
  challenge?: unknown;
  secret?: unknown;
  way?: unknown;
  /** Base58: of the text, or of the transaction. The latter may be missing when the app sent nothing back. */
  signature?: unknown;
}

/** Gives the pass only for the page's secret together with proof from the wallet. */
export async function finishSignIn(deps: SignInDeps, body: FinishBody): Promise<{ response: FinishResponse; passToken?: string }> {
  const refuse = (error: ServerRefusal, detail?: string) => ({ response: { error, detail } });
  if (!deps.secret) return refuse("not_set_up");
  const { challenge: token, secret, way, signature } = body;
  if (!isText(token) || !isText(secret) || (way !== "text" && way !== "transaction")) return refuse("bad_request");
  if (signature !== undefined && typeof signature !== "string") return refuse("bad_request");

  const challenge = readChallenge(deps.secret, token);
  if (!challenge) return refuse("number_invalid");
  if (deps.now() >= challenge.expiresAt) return refuse("number_expired");
  // Before the chain is asked: who only read the memo there learns nothing here.
  if (!sameText(sha256(secret), challenge.secretHash)) return refuse("wrong_secret");

  const number = numberOf(token);
  if (way === "text") {
    if (!textSignedBy(challenge.wallet, signInText({ ...challenge, number }), signature)) return refuse("text_wrong_wallet");
  } else {
    try {
      const found = await findSignInTx(deps.chain, { wallet: challenge.wallet, memo: signInMemo(number), issuedAt: challenge.issuedAt, signature });
      if ("pending" in found) return { response: { status: "pending" } };
      if ("error" in found) return refuse(found.error, found.detail);
    } catch (e) {
      console.error("[sign-in] solana", e instanceof Error ? e.message : e);
      return refuse("rpc_error");
    }
  }
  const { token: passToken, pass }: { token: string; pass: Pass } = issuePass(deps.secret, challenge.wallet, deps.now());
  return { response: { status: "ok", pass }, passToken };
}

function textSignedBy(wallet: string, text: string, signature: string | undefined): boolean {
  try {
    return nacl.sign.detached.verify(new TextEncoder().encode(text), bs58.decode(signature ?? ""), bs58.decode(wallet));
  } catch {
    // Not base58, or not 64 bytes.
    return false;
  }
}
