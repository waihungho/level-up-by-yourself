/* Client-safe: the parts of the game that ask for the pass, one switch for each. */

/** The routes that save something for a wallet, and the step whose switch they follow. */
export const STEP_OF = {
  "shop/buy": "gems",
  "shop/gear": "gems",
  evolution: "agents",
  summon: "agents",
  squad: "squad",
  "expeditions/start": "squad",
  "expeditions/claim": "squad",
  "life/habits": "daily",
  "life/session": "daily",
  "life/checkin": "daily",
  "pass/checkin": "daily",
  "pass/claim": "daily",
  "tasks/complete": "daily",
  "battle/start": "fights",
  "battle/turn": "fights",
} as const;

export type SavingRoute = keyof typeof STEP_OF;
export type Step = (typeof STEP_OF)[SavingRoute];

export const STEPS: readonly Step[] = ["gems", "agents", "squad", "daily", "fights"];

/**
 * "count": the wallet in the request is believed, the pass is only counted.
 * "protect": a wallet that signed in once is accepted only with its pass; all others as before.
 * "only": nothing is saved without the pass.
 */
export type Position = "count" | "protect" | "only";

/** What the server answers (401) instead of saving. */
export const SIGN_IN_ERROR = "sign_in";
export const PLEASE_SIGN_IN = "Please sign in";

/** Carries the pass inside Cherry, whose frame gets no cookie from us. */
export const PASS_HEADER = "x-levelup-pass";
