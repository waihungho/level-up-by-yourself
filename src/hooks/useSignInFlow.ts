import { useEffect, useRef } from "react";
import bs58 from "bs58";
import { useUnifiedWallet } from "@/hooks/useUnifiedWallet";
import { runSignIn, type FlowDeps } from "@/lib/sign-in/flow";
import type { Pass, SignInWay } from "@/lib/sign-in/shared";
import { buildSignInTransaction } from "@/lib/sign-in/transaction";

/** A sign-in with the wallet that is connected: a free signed text where the wallet can, else the small transfer to oneself. */
export function useSignInFlow() {
  const { publicKey, signMessage, sendTransaction, connection } = useUnifiedWallet();
  const wallet = publicKey?.toBase58() ?? null;
  const way: SignInWay = signMessage ? "text" : "transaction";

  const walletRef = useRef(wallet);
  useEffect(() => {
    walletRef.current = wallet;
  }, [wallet]);

  const run = (forWallet: string, onStep: FlowDeps["onStep"] = () => {}): Promise<Pass> =>
    runSignIn({
      way,
      wallet: forWallet,
      walletNow: () => walletRef.current,
      signText: async (text) => bs58.encode(await signMessage!(new TextEncoder().encode(text))),
      prepareTransaction: async (memo) => {
        const tx = await buildSignInTransaction(connection, forWallet, memo);
        return () => sendTransaction(tx, connection);
      },
      onStep,
      fetch: (...args) => fetch(...args),
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      now: Date.now,
    });

  return { wallet, way, run };
}
