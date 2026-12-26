import { detectCherryHost } from "@/lib/cherry/env";
import { PASS_HEADER } from "./steps";

/*
 * Inside Cherry the player is signed in by Cherry's own proof (CherrySession). Browsers send no cookie of
 * ours in that frame, so the pass made from the proof stays in this page's memory and goes along as a header.
 */

interface CherryPass {
  wallet: string;
  token: string;
}

/** The first action may be faster than Cherry's answer. */
const WAIT_MS = 2_000;

let kept: CherryPass | null = null;
let gaveUp = false;
let arrived: () => void;
const arrival = new Promise<void>((resolve) => {
  arrived = resolve;
});

/** Null when there is none to wait for (no answer, or signing in is not set up). */
export function keepCherryPass(pass: CherryPass | null): void {
  kept = pass;
  arrived();
}

export async function passHeaders(wallet: string): Promise<Record<string, string>> {
  if (!detectCherryHost()) return {};
  if (!kept && !gaveUp) {
    await Promise.race([arrival, new Promise((resolve) => setTimeout(resolve, WAIT_MS))]);
    gaveUp = true;
  }
  return kept?.wallet === wallet ? { [PASS_HEADER]: kept.token } : {};
}
