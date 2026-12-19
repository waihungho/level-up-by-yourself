import { SystemProgram, Transaction } from "@solana/web3.js";
import { withAppReference } from "@cherrydotfun/miniapp-sdk/solana";
import { MEMO_PROGRAM_ID } from "@/lib/sol-payment";
import { CHERRY_APP_ID } from "./config";

const LABELS: Record<string, string> = {
  gems: "Buy a gem pack",
  recharge: "Recharge today's fights",
  nft: "Mint this agent as an NFT",
  pass: "Unlock the Premium Season Pass",
  summon: "Summon a new agent",
  blink: "Record a challenge",
};

/** One line for Cherry's wallet sheet, from the tx's `levelup:<purpose>:…` memo. */
export function cherryLabelFor(tx: Transaction): string {
  const memo = tx.instructions.find((ix) => ix.programId.equals(MEMO_PROGRAM_ID));
  const purpose = memo?.data.toString("utf8").match(/^levelup:([a-z-]+):/)?.[1];
  return (purpose && LABELS[purpose]) || "Pay for a Level Up by Yourself action";
}

/**
 * Adds the app's Cherry reference key (read-only, non-signer) to the first SOL transfer, so Cherry
 * attributes the volume to this game. Skipped when the tx already carries a signature (the NFT mint is
 * partly signed by our server, and changing it would void that signature). Programs ignore the extra
 * account, and RPC still parses the transfer, so on-chain payment checks are unaffected.
 */
export function withCherryReference(tx: Transaction): Transaction {
  if (tx.signatures.some((s) => s.signature !== null)) return tx;
  const i = tx.instructions.findIndex((ix) => ix.programId.equals(SystemProgram.programId));
  if (i >= 0) tx.instructions[i] = withAppReference(tx.instructions[i], CHERRY_APP_ID);
  return tx;
}
