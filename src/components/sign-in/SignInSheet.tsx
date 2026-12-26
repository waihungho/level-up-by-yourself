"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useSignInFlow } from "@/hooks/useSignInFlow";
import { rememberPass, type Answer, type Question } from "@/lib/sign-in/ask";
import { SignInFailure, type FailureCode } from "@/lib/sign-in/flow";
import { FAILURES, shortWallet, untilDay } from "@/lib/sign-in/messages";
import type { Step } from "@/lib/sign-in/steps";
import { showToast } from "./toast";

export interface SignInSheetProps {
  question: Question;
  onAnswer: (answer: Answer) => void;
}

const WHY = {
  buy: "This keeps others from spending your gems.",
  squad: "This keeps others from changing your squad.",
  fight: "This keeps others from using up your fights.",
  other: "This keeps others from using your agents and gems.",
};
const AGAIN = {
  buy: "Sign in again and your purchase goes on.",
  squad: "Sign in again and your squad is saved.",
  fight: "Sign in again and your fight starts.",
  other: "Please sign in again.",
};
const NOTHING_LOST = {
  buy: "Nothing was bought, and you still have all your gems.",
  squad: "Your squad is not saved yet.",
  fight: "No fight was used up.",
  other: "You are connected, but not signed in.",
};
const COST = {
  text: "It is free and moves no money.",
  transaction: "You pay the game nothing, only a network fee below 1 cent.",
};
/** These failures are the wallet's; all others get their own sentence. */
const WALLET_SAID_NO: readonly FailureCode[] = ["wallet_closed", "wallet_error", "app_silent"];

const WAITS: Record<Step, string> = {
  gems: "gems",
  agents: "evolutions, free summons",
  squad: "squad, expeditions",
  daily: "tasks, Real Life, pass rewards",
  fights: "fights",
};
const PICTURE: Record<keyof typeof WHY, { icon: IconName; tone: string }> = {
  buy: { icon: "gem", tone: "tone-rose" },
  squad: { icon: "agents", tone: "tone-sky" },
  fight: { icon: "battle", tone: "tone-coral" },
  other: { icon: "star", tone: "tone-grape" },
};

/** "Gems, squad, expeditions and fights" */
function waitList(steps: Step[]): string {
  const words = steps.flatMap((s) => WAITS[s].split(", "));
  const text = words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words.join();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

interface ButtonProps {
  onClick: () => void;
  children: ReactNode;
}
const Primary = ({ onClick, children }: ButtonProps) => (
  <button type="button" onClick={onClick} className="lu-btn lu-btn-primary w-full">
    {children}
  </button>
);
const Quiet = ({ onClick, children }: ButtonProps) => (
  <button type="button" onClick={onClick} className="lu-sheet-quiet">
    {children}
  </button>
);

/** A wallet may stay silent for minutes; after this time the player can leave. */
const SILENT_MS = 20_000;

type View = "question" | "checking" | "not_now" | { failed: FailureCode };

export function SignInSheet({ question, onAnswer }: SignInSheetProps) {
  const { wallet, ask, waits } = question;
  const { way, run } = useSignInFlow();
  const [view, setView] = useState<View>("question");
  const alive = useRef(true);
  const box = useRef<HTMLElement>(null);
  const titleId = useId();
  const about = ask?.about ?? "other";

  useEffect(() => {
    alive.current = true;
    const before = document.activeElement as HTMLElement | null;
    return () => {
      alive.current = false;
      before?.focus?.();
    };
  }, []);

  // Every new view is read out from its title.
  useEffect(() => {
    box.current?.focus();
  }, [view]);

  const [silent, setSilent] = useState(false);
  useEffect(() => {
    if (view !== "checking") return;
    const timer = setTimeout(() => setSilent(true), SILENT_MS);
    return () => {
      clearTimeout(timer);
      setSilent(false);
    };
  }, [view]);

  async function signIn() {
    setView("checking");
    try {
      const pass = await run(wallet);
      rememberPass(pass);
      if (!alive.current) return;
      showToast(`Signed in until ${untilDay(pass.until)}`);
      onAnswer("signed");
    } catch (e) {
      if (!(e instanceof SignInFailure)) console.error("[sign-in]", e);
      if (alive.current) setView({ failed: e instanceof SignInFailure ? e.code : "internal" });
    }
  }

  /** Where the server would refuse, the player first reads what waits. Everywhere else the action just goes on. */
  function notNow() {
    if (ask && waits.includes(ask.step)) setView("not_now");
    else onAnswer("later");
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape" && (view !== "checking" || silent)) {
      if (view === "not_now") onAnswer("later");
      else notNow();
    }
    if (e.key !== "Tab") return;
    // The page behind stays out of reach.
    const buttons = [...(box.current?.querySelectorAll("button") ?? [])];
    const edge = e.shiftKey ? buttons[0] : buttons.at(-1);
    if (buttons.length && document.activeElement !== edge && document.activeElement !== box.current) return;
    e.preventDefault();
    (e.shiftKey ? buttons.at(-1) : buttons[0])?.focus();
  }

  let title: string;
  let badge: { tone: string; icon: IconName } | null;
  let text: ReactNode;
  let buttons: ReactNode = null;

  if (view === "checking") {
    title = "One moment…";
    badge = null;
    text = <p>The game is checking your sign-in.</p>;
    if (silent) buttons = <Quiet onClick={notNow}>Not now</Quiet>;
  } else if (view === "not_now") {
    title = "No problem";
    badge = { tone: "tone-sky", icon: "check" };
    text = (
      <>
        <p className="lu-sheet-tick">
          <span className="text-lu-good">
            <Icon name="check" size={22} />
          </span>
          You can still look at everything and pay with SOL.
        </p>
        <p className="lu-sheet-tick">
          <span className="text-lu-bad">
            <Icon name="close" size={22} />
          </span>
          {waitList(waits)} wait until you sign in.
        </p>
      </>
    );
    buttons = (
      <>
        <Primary onClick={() => onAnswer("later")}>OK</Primary>
        <Quiet onClick={signIn}>Sign in</Quiet>
      </>
    );
  } else if (typeof view === "object") {
    title = "That did not work";
    badge = { tone: "tone-coral", icon: "close" };
    text = (
      <>
        <p>{WALLET_SAID_NO.includes(view.failed) ? "Your wallet said no or did not answer." : FAILURES[view.failed]}</p>
        <p>{NOTHING_LOST[about]}</p>
      </>
    );
    buttons = (
      <>
        <Primary onClick={signIn}>Try again</Primary>
        <Quiet onClick={notNow}>Not now</Quiet>
      </>
    );
  } else {
    const other = question.why === "other";
    title = other ? "Another wallet" : question.why === "over" ? "Your month is over" : "Sign in once a month";
    badge = other ? { tone: "tone-coral", icon: "agents" } : { tone: "tone-sun", icon: "pass" };
    text = (
      <>
        <p>
          {question.why === "other"
            ? `You signed in with ${shortWallet(question.signedIn)}, but now ${shortWallet(wallet)} is connected.`
            : question.why === "over"
              ? AGAIN[about]
              : WHY[about]}
        </p>
        <p>{COST[way]}</p>
      </>
    );
    buttons = (
      <>
        <Primary onClick={signIn}>{other ? `Sign in with ${shortWallet(wallet)}` : "Sign in"}</Primary>
        <Quiet onClick={notNow}>Not now</Quiet>
      </>
    );
  }

  return (
    <div className="lu-shade">
      <section ref={box} tabIndex={-1} onKeyDown={onKeyDown} className="lu-card lu-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="flex items-center gap-3">
          {badge && (
            <span className={`lu-badge ${badge.tone}`}>
              <Icon name={badge.icon} size={24} />
            </span>
          )}
          <p id={titleId} role="heading" aria-level={2} className="lu-display text-[21px] flex-1">
            {title}
          </p>
        </div>
        <div className="lu-sheet-say">{text}</div>
        {view === "checking" && (
          <div className="lu-loading justify-center" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
        )}
        {view === "question" && ask && (
          <div className="lu-sheet-next">
            <span className={`lu-badge ${PICTURE[about].tone}`}>
              <Icon name={PICTURE[about].icon} size={22} />
            </span>
            <span className="min-w-0">
              <span className="block text-[12px] text-lu-dim">Goes on by itself</span>
              <span className="lu-display block text-[15px]">{ask.label}</span>
            </span>
          </div>
        )}
        {buttons && <div className="grid gap-1">{buttons}</div>}
      </section>
    </div>
  );
}
