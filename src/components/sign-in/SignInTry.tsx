"use client";
import { useEffect, useRef, useState } from "react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { BackLink } from "@/components/ui/BackLink";
import { Loading } from "@/components/ui/Loading";
import { useUnifiedWallet } from "@/hooks/useUnifiedWallet";
import { useSignInTry, type FailureView, type StepView } from "@/hooks/useSignInTry";
import type { StepId } from "@/lib/sign-in/flow";
import { FAILURES, seconds, shortWallet, untilDay } from "@/lib/sign-in/messages";
import type { SignInWay } from "@/lib/sign-in/shared";

const STEPS: Record<SignInWay, Record<StepId, string>> = {
  text: {
    number: "Get a number from the game",
    wallet: "Sign the text in your wallet",
    check: "The game checks the signature",
    keep: "Keep the pass on this device",
  },
  transaction: {
    number: "Get a number from the game",
    wallet: "Approve in your wallet",
    check: "Find the transaction on Solana",
    keep: "Keep the pass on this device",
  },
};
const ORDER: StepId[] = ["number", "wallet", "check", "keep"];

const WAYS: Record<SignInWay, { name: string; before: string }> = {
  text: { name: "signed text", before: "Your wallet shows one short text to sign. It is free, and no coins move." },
  transaction: {
    name: "transaction through the app",
    before:
      "Your wallet shows a tiny transaction from your wallet to itself. It costs only the network fee, usually about 0.000005 SOL. Nothing goes to the game.",
  },
};

export function SignInTry() {
  const { server, wallet, way, pass, kept, steps, failure, busy, signIn, signOut, reload } = useSignInTry();
  const forThisWallet = pass !== null && (wallet === null || wallet === pass.wallet);

  return (
    <main className="lu-page space-y-4">
      <BackLink href="/">Back</BackLink>
      <header>
        <h1 className="text-[24px]">Sign-in test</h1>
        <p className="text-lu-dim mt-1">A try for one question: does signing in once a month work on this device?</p>
      </header>

      {server === "loading" && <Loading label="Looking for your pass" />}

      {server === "not_set_up" && (
        <section className="lu-card" role="status">
          <h2 className="text-[18px]">Not set up yet</h2>
          <p className="mt-2">Signing in is not set up yet. Everything else in the game works as always.</p>
        </section>
      )}

      {server === "unknown" && (
        <button type="button" onClick={reload} className="lu-btn">
          Ask the server again
        </button>
      )}

      {server === "ready" && pass && (
        <section className="lu-card" role="status">
          <h2 className={`text-[18px] ${forThisWallet ? "text-lu-good" : ""}`}>{forThisWallet ? "Signed in" : "Another wallet"}</h2>
          <p className="mt-2 text-[17px] font-bold">
            {forThisWallet
              ? `${kept ? "Still signed in" : "Signed in"} as ${shortWallet(pass.wallet)} until ${untilDay(pass.until)}`
              : `The pass is for ${shortWallet(pass.wallet)}. Your wallet is now ${shortWallet(wallet!)}, so please sign in again.`}
          </p>
          {forThisWallet && !kept && (
            <p className="mt-2 text-lu-dim">Now wait a minute, close the app or browser completely, open it again and come back to this page.</p>
          )}
          <button type="button" onClick={signOut} disabled={busy} className="lu-btn mt-4">
            Sign out
          </button>
        </section>
      )}

      {server === "ready" && !forThisWallet && (
        <section className="lu-card">
          <h2 className="text-[18px]">Sign in for 30 days</h2>
          {wallet ? (
            <>
              <p className="mt-2">
                Wallet <b>{shortWallet(wallet)}</b>. This device uses: <b>{WAYS[way].name}</b>.
              </p>
              <p className="mt-2 text-lu-dim">{WAYS[way].before}</p>
              <button type="button" onClick={signIn} disabled={busy} className="lu-btn lu-btn-primary mt-4">
                {busy ? "Signing in…" : failure ? "Try again" : "Sign in"}
              </button>
            </>
          ) : (
            <>
              <p className="mt-2 mb-4">First connect your wallet.</p>
              <ConnectButton />
            </>
          )}
        </section>
      )}

      {steps.length > 0 && <Steps way={way} steps={steps} />}
      {failure && <Failure failure={failure} way={way} wallet={wallet} />}
    </main>
  );
}

/** Not WalletConnectButton: sharing that with the start page makes the bundler enlarge every page by 3 kB. */
function ConnectButton() {
  const { connect, isMobile } = useUnifiedWallet();
  const { setVisible } = useWalletModal();
  return (
    <button type="button" onClick={() => (isMobile ? connect() : setVisible(true))} className="lu-btn lu-btn-primary">
      Connect Wallet
    </button>
  );
}

const MARKS = { running: "…", done: "✓", failed: "✗" };
const MARK_COLORS = { running: "text-lu-accent", done: "text-lu-good", failed: "text-lu-bad" };

function Steps({ way, steps }: { way: SignInWay; steps: StepView[] }) {
  const running = steps.some((s) => s.state === "running");
  const now = useNow(running);
  return (
    <section className="lu-card">
      <h2 className="text-[18px]">Steps</h2>
      <ol className="mt-2 space-y-2">
        {ORDER.map((id, i) => {
          const s = steps.find((x) => x.id === id);
          return (
            <li key={id} className={`flex gap-2 ${s ? "" : "text-lu-dim"}`}>
              <span className={`w-5 shrink-0 text-center font-bold ${s ? MARK_COLORS[s.state] : ""}`} aria-hidden="true">
                {s ? MARKS[s.state] : i + 1}
              </span>
              <span className="flex-1 min-w-0">
                {STEPS[way][id]}
                {s && <span className="sr-only"> ({s.state})</span>}
              </span>
              {s && <span className="shrink-0 font-bold tabular-nums">{seconds(s.state === "running" ? Math.max(now - s.startedAt, 0) : s.ms)}</span>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The time, renewed a few times a second while `on`. */
function useNow(on: boolean): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!on) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [on]);
  return now;
}

function Failure({ failure, way, wallet }: { failure: FailureView; way: SignInWay; wallet: string | null }) {
  // The whole box must be on the screenshot, not behind the menu at the bottom.
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    box.current?.scrollIntoView({ block: "center" });
  }, []);

  return (
    <section ref={box} className="lu-card" role="alert" style={{ borderColor: "var(--lu-bad)" }}>
      <h2 className="text-[18px] text-lu-bad">It did not work</h2>
      <p className="mt-2 text-[17px] font-bold">{FAILURES[failure.code]}</p>
      <p className="mt-3 text-[13px] text-lu-dim break-words">
        For the screenshot: {failure.code}, {WAYS[way].name}, {wallet ? shortWallet(wallet) : "no wallet"}, {new Date(failure.at).toLocaleTimeString("en-GB")}
        {failure.detail ? `. It said: “${failure.detail}”` : ""}
      </p>
    </section>
  );
}
