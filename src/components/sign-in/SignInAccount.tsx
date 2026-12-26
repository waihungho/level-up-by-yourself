"use client";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useIsCherryHost } from "@/hooks/useIsCherryHost";
import { onSessionChange, rememberPass, sessionFor, signInNow } from "@/lib/sign-in/ask";
import { shortWallet, untilDay } from "@/lib/sign-in/messages";
import { showToast } from "./toast";

/** At the bottom of Home: who is signed in here, until when, and "Sign out". */
export function SignInAccount({ wallet }: { wallet: string }) {
  const cherry = useIsCherryHost();
  /** End of this wallet's pass; null: not signed in; undefined: not known, so nothing is shown. */
  const [until, setUntil] = useState<number | null>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    const load = () =>
      sessionFor(wallet).then((now) => {
        if (current) setUntil(now?.ready ? (now.pass?.wallet === wallet ? now.pass.until : null) : undefined);
      });
    void load();
    const stop = onSessionChange(load);
    return () => {
      current = false;
      stop();
    };
  }, [wallet]);

  // Cherry signs its players in by itself.
  if (cherry || until === undefined) return null;

  async function signOut() {
    setBusy(true);
    const ok = await fetch("/api/sign-in/session", { method: "DELETE" }).then((res) => res.ok, () => false);
    setBusy(false);
    if (ok) rememberPass(null);
    showToast(ok ? "Signed out on this device" : "That did not work. Please try again.");
  }

  const signedIn = until !== null;
  return (
    <section className="lu-card mt-5">
      <div className="flex items-center gap-3">
        <span className={`lu-badge ${signedIn ? "tone-mint" : "tone-sky"}`}>
          <Icon name={signedIn ? "check" : "agents"} size={22} />
        </span>
        <div className="flex-1 min-w-0">
          <p role="heading" aria-level={2} className="lu-display text-[17px]">
            My account
          </p>
          <p className="text-[13px] text-lu-dim">Wallet {shortWallet(wallet)}</p>
        </div>
      </div>
      <div className="flex items-center gap-3 mt-3">
        <p className={`flex-1 min-w-0 text-[15px] font-bold leading-snug ${signedIn ? "text-lu-good" : ""}`}>{signedIn ? `Signed in until ${untilDay(until)}` : "Not signed in"}</p>
        <button type="button" disabled={busy} onClick={signedIn ? signOut : () => void signInNow(wallet)} className="lu-btn shrink-0">
          {signedIn ? "Sign out" : "Sign in"}
        </button>
      </div>
    </section>
  );
}
