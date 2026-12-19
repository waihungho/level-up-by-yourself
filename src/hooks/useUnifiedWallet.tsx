"use client";

import { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useConnection } from "@solana/wallet-adapter-react";
import { PublicKey, Transaction, Connection } from "@solana/web3.js";
import {
  isMobileBridge,
  initMobileBridge,
  cleanupMobileBridge,
  mobileSendTransaction,
  getMobileConnection,
  mobileRequestConnect,
  mobileRequestDisconnect,
} from "@/lib/mobile-bridge";
import { CherryWalletAdapterName, withTransactionLabel } from "@cherrydotfun/miniapp-sdk/solana";
import { cherryLabelFor, withCherryReference } from "@/lib/cherry/transactions";

export interface UnifiedWalletState {
  publicKey: PublicKey | null;
  connected: boolean;
  isMobile: boolean;
  connection: Connection;
  connect: () => void;
  sendTransaction: (tx: Transaction, conn: Connection) => Promise<string>;
  /** Desktop only: the mobile bridge has no sign_message, so callers must treat undefined as "can't sign". */
  signMessage: ((message: Uint8Array) => Promise<Uint8Array>) | undefined;
  disconnect: () => void;
  wallet: ReturnType<typeof useWallet>["wallet"];
}

const UnifiedWalletContext = createContext<UnifiedWalletState | null>(null);

export function UnifiedWalletProvider({ children }: { children: React.ReactNode }) {
  const browserWallet = useWallet();
  const { connection: browserConnection } = useConnection();

  const [mobileAddress, setMobileAddress] = useState<string | null>(null);
  const [mobile, setMobile] = useState(() => isMobileBridge());

  // Re-check for mobile bridge flag shortly after mount (handles late injection)
  useEffect(() => {
    if (mobile) return;
    const timer = setTimeout(() => {
      if (isMobileBridge()) setMobile(true);
    }, 500);
    return () => clearTimeout(timer);
  }, [mobile]);

  // Initialize mobile bridge ONCE in the provider — never torn down by page navigation
  useEffect(() => {
    if (!mobile) return;
    initMobileBridge(setMobileAddress);
    return () => cleanupMobileBridge();
  }, [mobile]);

  const publicKey = mobile && mobileAddress
    ? new PublicKey(mobileAddress)
    : browserWallet.publicKey;

  const connected = mobile ? !!mobileAddress : browserWallet.connected;

  const connection = useMemo(
    () => (mobile ? getMobileConnection() : browserConnection),
    [mobile, browserConnection]
  );

  const sendTransaction = useCallback(
    async (tx: Transaction, conn: Connection) => {
      if (mobile) {
        return mobileSendTransaction(tx);
      }
      if (browserWallet.wallet?.adapter.name === CherryWalletAdapterName) {
        const labelled = withCherryReference(tx);
        return withTransactionLabel(cherryLabelFor(labelled), () => browserWallet.sendTransaction(labelled, conn));
      }
      return browserWallet.sendTransaction(tx, conn);
    },
    [mobile, browserWallet]
  );

  const connect = useCallback(() => {
    if (mobile) {
      mobileRequestConnect();
    } else {
      browserWallet.connect();
    }
  }, [mobile, browserWallet]);

  const disconnect = useCallback(() => {
    if (mobile) {
      mobileRequestDisconnect();
      setMobileAddress(null);
    } else {
      browserWallet.disconnect();
    }
  }, [mobile, browserWallet]);

  const value = useMemo(
    () => ({
      publicKey,
      connected,
      isMobile: mobile,
      connection,
      connect,
      sendTransaction,
      signMessage: mobile ? undefined : browserWallet.signMessage,
      disconnect,
      wallet: browserWallet.wallet,
    }),
    [publicKey, connected, mobile, connection, connect, sendTransaction, browserWallet.signMessage, disconnect, browserWallet.wallet]
  );

  return (
    <UnifiedWalletContext.Provider value={value}>
      {children}
    </UnifiedWalletContext.Provider>
  );
}

export function useUnifiedWallet(): UnifiedWalletState {
  const ctx = useContext(UnifiedWalletContext);
  if (!ctx) {
    throw new Error("useUnifiedWallet must be used within UnifiedWalletProvider");
  }
  return ctx;
}
