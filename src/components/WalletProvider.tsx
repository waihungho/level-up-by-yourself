"use client";
import { FC, ReactNode, useMemo, useCallback } from "react";
import { WalletAdapterNetwork, WalletError } from "@solana/wallet-adapter-base";
import { ConnectionProvider, WalletProvider as SolanaWalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { PhantomWalletAdapter, SolflareWalletAdapter } from "@solana/wallet-adapter-wallets";
import { clusterApiUrl } from "@solana/web3.js";
import { CherryWalletAdapter } from "@cherrydotfun/miniapp-sdk/solana";
import { CherrySession } from "@/components/CherrySession";
import { useIsCherryHost } from "@/hooks/useIsCherryHost";
import "@solana/wallet-adapter-react-ui/styles.css";

export const WalletProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const network = (process.env.NEXT_PUBLIC_SOLANA_NETWORK as WalletAdapterNetwork) || WalletAdapterNetwork.Mainnet;
  const endpoint = useMemo(() => process.env.NEXT_PUBLIC_SOLANA_RPC_URL || clusterApiUrl(network), [network]);
  // Inside Cherry the only wallet is the user's Cherry wallet (Cherry's policy forbids offering others).
  const cherry = useIsCherryHost();
  const wallets = useMemo(
    () => (cherry ? [new CherryWalletAdapter()] : [new PhantomWalletAdapter(), new SolflareWalletAdapter()]),
    [cherry]
  );

  const onError = useCallback((error: WalletError) => {
    if (error.message?.includes("rejected")) return;
    console.error("Wallet error:", error);
  }, []);

  return (
    <ConnectionProvider endpoint={endpoint}>
      <SolanaWalletProvider wallets={wallets} autoConnect onError={onError}>
        <WalletModalProvider>
          {cherry && <CherrySession />}
          {children}
        </WalletModalProvider>
      </SolanaWalletProvider>
    </ConnectionProvider>
  );
};
