import { PublicKey, SystemProgram, Transaction, TransactionInstruction, type Connection } from "@solana/web3.js";
import { MEMO_PROGRAM_ID } from "@/lib/sol-payment";

/** The smallest transfer there is, from the wallet to itself, with the sign-in memo. Only the network fee is paid. */
export async function buildSignInTransaction(connection: Pick<Connection, "getLatestBlockhash">, wallet: string, memo: string): Promise<Transaction> {
  const own = new PublicKey(wallet);
  const { blockhash } = await connection.getLatestBlockhash();
  return new Transaction({ feePayer: own, recentBlockhash: blockhash }).add(
    SystemProgram.transfer({ fromPubkey: own, toPubkey: own, lamports: 1 }),
    new TransactionInstruction({ programId: MEMO_PROGRAM_ID, keys: [], data: Buffer.from(memo, "utf8") })
  );
}
