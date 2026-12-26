"use client";
import { useEffect, useRef, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { CherryMiniAppProvider, useCherryMiniApp } from "@cherrydotfun/miniapp-sdk/react";
import { CherryWalletAdapterName } from "@cherrydotfun/miniapp-sdk/solana";
import { keepCherryPass } from "@/lib/sign-in/cherry-pass";

/**
 * Inside Cherry: answers the host handshake, selects the Cherry wallet (the provider's autoConnect then
 * connects it with no button or signature), and has our backend verify the launch token. A token our
 * backend rejects (another app's, expired, forged) disconnects the wallet and stops re-selecting it.
 */
function CherrySessionInner() {
  const { wallet, select, disconnect } = useWallet();
  const { launchToken } = useCherryMiniApp();
  const [rejected, setRejected] = useState(false);
  const verified = useRef<string | null>(null);

  useEffect(() => {
    if (rejected || wallet?.adapter.name === CherryWalletAdapterName) return;
    select(CherryWalletAdapterName);
  }, [wallet, select, rejected]);

  useEffect(() => {
    if (!launchToken || verified.current === launchToken) return;
    verified.current = launchToken;
    fetch("/api/cherry/session", { method: "POST", headers: { Authorization: `Bearer ${launchToken}` } })
      .then(async (res) => {
        const data: { wallet?: string; pass?: string | null } = await res.json().catch(() => ({}));
        keepCherryPass(res.ok && data.wallet && data.pass ? { wallet: data.wallet, token: data.pass } : null);
        if (res.status === 401 || res.status === 403) {
          setRejected(true);
          void disconnect();
        }
      })
      .catch(() => {
        keepCherryPass(null);
        /* network error: keep the session; Cherry already signed the user in */
      });
  }, [launchToken, disconnect]);

  return null;
}

export function CherrySession() {
  return (
    <CherryMiniAppProvider>
      <CherrySessionInner />
    </CherryMiniAppProvider>
  );
}
