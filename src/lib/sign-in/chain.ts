import { ComputeBudgetProgram, Connection, PublicKey, SystemProgram } from "@solana/web3.js";
import bs58 from "bs58";
import { MEMO_PROGRAM_ID } from "@/lib/sol-payment";
import type { ServerRefusal } from "./shared";

/* Server only: finds the sign-in transaction on Solana and checks it. */

type Key = string | { toBase58(): string };

/** The parts of a jsonParsed transaction the check reads. */
export interface SignInTx {
  blockTime?: number | null;
  meta?: { err: unknown } | null;
  transaction: {
    message: {
      accountKeys: Array<{ pubkey: Key; signer?: boolean }>;
      instructions: Array<{ programId: Key; parsed?: unknown }>;
    };
  };
}

export interface Chain {
  transaction(signature: string): Promise<SignInTx | null>;
  /** The wallet's newest transactions with the memo text the network lists for each. */
  recent(wallet: string): Promise<Array<{ signature: string; memo: string | null }>>;
}

/** The network's clock and ours are not the same; the number itself already proves the order. */
export const CLOCK_SLACK_MS = 30 * 1000;

const text = (key: Key) => (typeof key === "string" ? key : key.toBase58());
const SYSTEM = SystemProgram.programId.toBase58();
const MEMO = MEMO_PROGRAM_ID.toBase58();
const FEES = ComputeBudgetProgram.programId.toBase58();

export type TxCheck = { ok: true } | { pending: true } | { error: ServerRefusal; detail?: string };

/**
 * Pure check: a successful transaction, not older than the number, signed by `wallet` alone, that
 * holds exactly one memo (ours), one transfer from the wallet to itself, and fee settings at most.
 */
export function checkSignInTx(tx: SignInTx, want: { wallet: string; memo: string; issuedAt: number }): TxCheck {
  if (!tx.meta || !tx.blockTime) return { pending: true };
  if (tx.meta.err) return { error: "tx_failed" };

  const { accountKeys, instructions } = tx.transaction.message;
  const signers = accountKeys.filter((k) => k.signer).map((k) => text(k.pubkey));
  if (signers.length !== 1 || signers[0] !== want.wallet) return { error: "tx_wrong_wallet" };
  if (tx.blockTime * 1000 < want.issuedAt - CLOCK_SLACK_MS) return { error: "tx_too_old" };

  let memos = 0;
  let transfers = 0;
  for (const ix of instructions) {
    const program = text(ix.programId);
    if (program === FEES) continue;
    if (program === MEMO) {
      if (ix.parsed !== want.memo) return { error: "tx_wrong_memo" };
      memos++;
    } else if (program === SYSTEM && isTransferToSelf(ix.parsed, want.wallet)) {
      transfers++;
    } else {
      return { error: "tx_extra", detail: program };
    }
  }
  if (memos !== 1) return { error: "tx_wrong_memo" };
  if (transfers !== 1) return { error: "tx_extra", detail: `${transfers} transfers` };
  return { ok: true };
}

function isTransferToSelf(parsed: unknown, wallet: string): boolean {
  const p = parsed as { type?: string; info?: { source?: string; destination?: string } } | undefined;
  return p?.type === "transfer" && p.info?.source === wallet && p.info?.destination === wallet;
}

function isSignature(value: string | undefined): value is string {
  try {
    return !!value && bs58.decode(value).length === 64;
  } catch {
    return false;
  }
}

/**
 * Looks once. Without a usable signature (the app sent nothing back) it searches the wallet's newest
 * transactions for the memo, so a sign-in is found even when the app stays silent.
 */
export async function findSignInTx(chain: Chain, want: { wallet: string; memo: string; issuedAt: number; signature?: string }): Promise<TxCheck> {
  let signature = want.signature;
  if (!isSignature(signature)) {
    // The network lists a memo as "[length] text".
    signature = (await chain.recent(want.wallet)).find((t) => t.memo?.includes(want.memo))?.signature;
    if (!signature) return { pending: true };
  }
  const tx = await chain.transaction(signature);
  return tx ? checkSignInTx(tx, want) : { pending: true };
}

const RECENT_LIMIT = 20;

export function solanaChain(rpcUrl: string): Chain {
  const connection = new Connection(rpcUrl, { commitment: "confirmed", disableRetryOnRateLimit: true });
  return {
    async transaction(signature) {
      const tx = await connection.getParsedTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
      return tx as unknown as SignInTx | null;
    },
    async recent(wallet) {
      const list = await connection.getSignaturesForAddress(new PublicKey(wallet), { limit: RECENT_LIMIT }, "confirmed");
      return list.map((t) => ({ signature: t.signature, memo: t.memo }));
    },
  };
}
