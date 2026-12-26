/*
 * The sign-in try: what the page and the server both need. Client-safe, no server imports.
 * The flow is described in CLAUDE.md, "Sign-in try".
 */

import type { Step } from "./steps";

/** Wallets that can sign a text use "text"; the phone app can only sign and send a transaction. */
export type SignInWay = "text" | "transaction";

export const NUMBER_TTL_MS = 5 * 60 * 1000;
export const PASS_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** The memo a sign-in transaction carries. The number is public on the chain and useless without the page's secret. */
export function signInMemo(number: string): string {
  return `levelup:signin:${number}`;
}

/** The text a wallet signs. The site is in it so that a wallet shows where the player signs in. */
export function signInText(input: { site: string; wallet: string; number: string; issuedAt: number }): string {
  return [
    "Level Up By Yourself",
    "Sign in for 30 days. This is free and moves no coins.",
    "",
    `Site: ${input.site}`,
    `Wallet: ${input.wallet}`,
    `Number: ${input.number}`,
    `Time: ${new Date(input.issuedAt).toISOString()}`,
  ].join("\n");
}

/** Why the server refused. Every code has its sentence in messages.ts. */
export type ServerRefusal =
  | "not_set_up"
  | "bad_request"
  | "other_site"
  | "number_invalid"
  | "number_expired"
  | "wrong_secret"
  | "text_wrong_wallet"
  | "tx_failed"
  | "tx_wrong_wallet"
  | "tx_too_old"
  | "tx_wrong_memo"
  | "tx_extra"
  | "rpc_error"
  | "internal";

export interface StartResponse {
  /** Signed by the server; the page hands it back unchanged. */
  challenge: string;
  number: string;
  text: string;
}

export interface Pass {
  wallet: string;
  /** End of the pass, ms since 1970. */
  until: number;
  /** When it was given; only in passes that are not for the usual 30 days. */
  from?: number;
}

export interface SessionResponse {
  /** False while SIGN_IN_SECRET is missing on the server. */
  ready: boolean;
  pass: Pass | null;
  /** The steps where the server would refuse the asked wallet without a new sign-in. */
  refuses: Step[];
}

export type FinishResponse = { status: "ok"; pass: Pass } | { status: "pending" } | { error: ServerRefusal; detail?: string };
