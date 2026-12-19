// @vitest-environment node
import { describe, expect, it } from "vitest";
import { Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import { getAppReferenceKey } from "@cherrydotfun/miniapp-sdk/solana";
import { MEMO_PROGRAM_ID } from "@/lib/sol-payment";
import { CHERRY_APP_ID } from "../config";
import { cherryLabelFor, withCherryReference } from "../transactions";

const payer = Keypair.generate();
const treasury = Keypair.generate().publicKey;

function payment(memo?: string) {
  const tx = new Transaction().add(SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: treasury, lamports: 1000 }));
  if (memo) tx.add(new TransactionInstruction({ programId: MEMO_PROGRAM_ID, keys: [], data: Buffer.from(memo, "utf8") }));
  tx.feePayer = payer.publicKey;
  tx.recentBlockhash = new PublicKey(Keypair.generate().publicKey).toBase58();
  return tx;
}

describe("cherryLabelFor", () => {
  it("names the purchase from the memo", () => {
    expect(cherryLabelFor(payment("levelup:gems:starter"))).toBe("Buy a gem pack");
    expect(cherryLabelFor(payment("levelup:summon:abc"))).toBe("Summon a new agent");
  });
  it("falls back to a generic label", () => {
    expect(cherryLabelFor(payment())).toBe("Pay for a Level Up by Yourself action");
  });
});

describe("withCherryReference", () => {
  it("appends the app reference key to the transfer, read-only and non-signer", () => {
    const tx = withCherryReference(payment("levelup:gems:starter"));
    const keys = tx.instructions[0].keys;
    expect(keys).toHaveLength(3);
    expect(keys[2]).toEqual({ pubkey: getAppReferenceKey(CHERRY_APP_ID), isSigner: false, isWritable: false });
    expect(tx.instructions[1].keys).toHaveLength(0);
  });
  it("leaves a partly signed transaction untouched", () => {
    const tx = payment();
    tx.partialSign(payer);
    withCherryReference(tx);
    expect(tx.instructions[0].keys).toHaveLength(2);
  });
});
