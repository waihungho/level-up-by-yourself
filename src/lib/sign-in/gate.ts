import { NextResponse, type NextRequest } from "next/server";
import { missingFields } from "@/lib/api-route";
import { countRequest, positionOf, rememberSignIn, signedInWallet, type PassKind } from "./gate-store";
import { PASS_COOKIE } from "./http";
import type { Pass } from "./shared";
import { PASS_HEADER, PLEASE_SIGN_IN, SIGN_IN_ERROR, STEP_OF, STEPS, type Position, type SavingRoute, type Step } from "./steps";
import { issuedAt, readPass, signInSecret } from "./tokens";

/* Server only: may this request save something for the wallet it names? Described in CLAUDE.md, "Sign-in". */

interface Seen {
  kind: PassKind;
  /** The pass, when it is genuine and not over. */
  pass: Pass | null;
  fromCookie: boolean;
}

/** Compares the pass in the request with the wallet the request names. Asks no database. */
function look(req: NextRequest, secret: string, wallet: unknown): Seen {
  const header = req.headers.get(PASS_HEADER);
  const token = header ?? req.cookies.get(PASS_COOKIE)?.value;
  const pass = readPass(secret, token, Date.now());
  const kind = !token ? "no_pass" : !pass ? "bad_pass" : pass.wallet === wallet ? "own_pass" : "other_wallet";
  return { kind, pass, fromCookie: header === null };
}

/** True when the wallet's passes were ended after this one was given. When the database cannot say, the pass counts. */
async function isEnded(pass: Pass): Promise<boolean> {
  const row = await signedInWallet(pass.wallet).catch(() => null);
  return row !== null && issuedAt(pass) < row.passesFrom;
}

/** When the database cannot say, nobody is kept out: the wallet passes for one that never signed in. */
const signedInOnce = async (wallet: string) => (await signedInWallet(wallet).catch(() => null)) !== null;

/** The table of SIGN-IN-NEXT.md. `kind` already says "bad_pass" for a pass that was ended. */
async function refuses(position: Position, kind: PassKind, wallet: string): Promise<boolean> {
  if (position === "count" || kind === "own_pass") return false;
  if (position === "only" || kind === "other_wallet") return true;
  return signedInOnce(wallet);
}

interface Options {
  /** Counted, but never refused: a fight that already runs, a payment that is already made. */
  always?: boolean;
}

/**
 * Every route that saves for a wallet asks this first and returns `refused` when it is there.
 * Trouble in here never keeps a player out.
 */
export async function walletFor(req: NextRequest, wallet: unknown, route: SavingRoute, { always = false }: Options = {}): Promise<{ refused: NextResponse | null }> {
  try {
    const secret = signInSecret();
    // Without the setting there are no passes, so nobody could be asked for one.
    if (!secret) return { refused: null };
    const position = await positionOf(STEP_OF[route]);
    const seen = look(req, secret, wallet);
    if (position === "count" || always) {
      countRequest(route, seen.kind, false);
      return { refused: null };
    }
    // The services expect a text. Anything else could mean one wallet here and another one there.
    if (typeof wallet !== "string" || !wallet) return { refused: missingFields() };

    let { kind } = seen;
    if (kind === "own_pass") {
      if (await isEnded(seen.pass!)) kind = "bad_pass";
      // Signed in before the table was there, or the note got lost. Cherry's proof is not a sign-in.
      else if (position === "protect" && seen.fromCookie && !(await signedInOnce(wallet))) rememberSignIn(wallet);
    }
    const no = await refuses(position, kind, wallet);
    countRequest(route, kind, no);
    return { refused: no ? NextResponse.json({ error: SIGN_IN_ERROR, message: PLEASE_SIGN_IN }, { status: 401, headers: { "Cache-Control": "no-store" } }) : null };
  } catch (e) {
    console.error("[sign-in] gate", e);
    return { refused: null };
  }
}

/** For the page: the pass this browser holds, and the steps that would refuse this wallet right now. */
export async function standing(req: NextRequest, secret: string, wallet: string | null): Promise<{ pass: Pass | null; refuses: Step[] }> {
  const seen = look(req, secret, wallet);
  const ended = seen.pass !== null && (await isEnded(seen.pass));
  const pass = ended ? null : seen.pass;
  if (!wallet) return { pass, refuses: [] };
  const kind = ended ? "bad_pass" : seen.kind;
  const answers = await Promise.all(STEPS.map(async (step) => refuses(await positionOf(step), kind, wallet)));
  return { pass, refuses: STEPS.filter((_, i) => answers[i]) };
}
