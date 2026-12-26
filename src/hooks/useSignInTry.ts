import { useCallback, useEffect, useState } from "react";
import { useSignInFlow } from "@/hooks/useSignInFlow";
import { rememberPass } from "@/lib/sign-in/ask";
import { readSession, signOut, SignInFailure, type FailureCode, type StepId } from "@/lib/sign-in/flow";
import type { Pass } from "@/lib/sign-in/shared";

export interface StepView {
  id: StepId;
  state: "running" | "done" | "failed";
  ms: number;
  startedAt: number;
}

export interface FailureView {
  code: FailureCode;
  detail?: string;
  at: number;
}

/** Set while a sign-in runs, so a page that Android threw away meanwhile can say so. Holds no secret. */
const RUNNING_KEY = "levelup-sign-in-running";
const RUNNING_MAX_MS = 10 * 60 * 1000;

function markRunning(on: boolean) {
  try {
    if (on) localStorage.setItem(RUNNING_KEY, String(Date.now()));
    else localStorage.removeItem(RUNNING_KEY);
  } catch {
    // Storage may be blocked; only the hint is lost.
  }
}

function wasInterrupted(): boolean {
  try {
    const at = Number(localStorage.getItem(RUNNING_KEY));
    return at > 0 && Date.now() - at < RUNNING_MAX_MS;
  } catch {
    return false;
  }
}

const toFailure = (e: unknown): FailureView => {
  if (!(e instanceof SignInFailure)) console.error("[sign-in]", e);
  const known = e instanceof SignInFailure ? e : new SignInFailure("internal", String(e));
  return { code: known.code, detail: known.detail, at: Date.now() };
};

export function useSignInTry() {
  const { wallet, way, run } = useSignInFlow();

  /** "loading" until the server has said whether this browser holds a pass. */
  const [server, setServer] = useState<"loading" | "ready" | "not_set_up" | "unknown">("loading");
  const [pass, setPass] = useState<Pass | null>(null);
  /** True when the pass was already there as the page opened. */
  const [kept, setKept] = useState(false);
  const [steps, setSteps] = useState<StepView[]>([]);
  const [failure, setFailure] = useState<FailureView | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const session = await readSession(fetch);
      setServer(session.ready ? "ready" : "not_set_up");
      setPass(session.pass);
      setKept(session.pass !== null);
      if (!session.pass && wasInterrupted()) setFailure({ code: "page_reloaded", at: Date.now() });
      else setFailure(null);
      markRunning(false);
    } catch (e) {
      setServer("unknown");
      setFailure(toFailure(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function signIn() {
    if (!wallet || busy) return;
    setBusy(true);
    setFailure(null);
    setSteps([]);
    markRunning(true);
    try {
      const got = await run(wallet, (id, state, ms) =>
        setSteps((all) => [...all.filter((s) => s.id !== id), { id, state, ms, startedAt: all.find((s) => s.id === id)?.startedAt ?? Date.now() }])
      );
      rememberPass(got);
      setPass(got);
      setKept(false);
    } catch (e) {
      setFailure(toFailure(e));
    } finally {
      markRunning(false);
      setBusy(false);
    }
  }

  async function leave() {
    setBusy(true);
    setFailure(null);
    try {
      await signOut(fetch);
      rememberPass(null);
      setPass(null);
      setSteps([]);
    } catch (e) {
      setFailure(toFailure(e));
    } finally {
      setBusy(false);
    }
  }

  return { server, wallet, way, pass, kept, steps, failure, busy, signIn, signOut: leave, reload: load };
}
