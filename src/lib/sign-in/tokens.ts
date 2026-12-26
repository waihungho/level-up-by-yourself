import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { NUMBER_TTL_MS, PASS_TTL_MS, type Pass } from "./shared";

/*
 * Server only. Both the one-time number and the 30-day pass are texts signed with SIGN_IN_SECRET, so
 * nothing is stored. The kind is part of what is signed: a number can never be used as a pass.
 */

const MIN_SECRET_LENGTH = 32;

/** The setting, or null while it is missing (or too short to be safe). */
export function signInSecret(): string | null {
  const secret = process.env.SIGN_IN_SECRET?.trim();
  return secret && secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

export const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("base64url");

export function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a, "utf8");
  const y = Buffer.from(b, "utf8");
  return x.length === y.length && timingSafeEqual(x, y);
}

type Kind = "number" | "pass";

const mac = (secret: string, kind: Kind, body: string) => createHmac("sha256", secret).update(`levelup-signin:${kind}:${body}`).digest("base64url");

function seal(secret: string, kind: Kind, payload: object): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${body}.${mac(secret, kind, body)}`;
}

/** The payload of a text this server signed for this kind, or null for anything else. */
function open(secret: string, kind: Kind, token: string): Record<string, unknown> | null {
  const [body, signature, ...rest] = token.split(".");
  if (!body || !signature || rest.length || !sameText(signature, mac(secret, kind, body))) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export interface Challenge {
  wallet: string;
  /** sha256 of the page's secret. The secret itself arrives only with the last request. */
  secretHash: string;
  site: string;
  issuedAt: number;
  expiresAt: number;
}

export function issueChallenge(secret: string, input: { wallet: string; secretHash: string; site: string; now: number }): { token: string; challenge: Challenge } {
  const challenge: Challenge = {
    wallet: input.wallet,
    secretHash: input.secretHash,
    site: input.site,
    issuedAt: input.now,
    expiresAt: input.now + NUMBER_TTL_MS,
  };
  return { token: seal(secret, "number", { ...challenge, random: randomBytes(16).toString("base64url") }), challenge };
}

export function readChallenge(secret: string, token: string): Challenge | null {
  return open(secret, "number", token) as Challenge | null;
}

/** The number the wallet signs: a hash of the whole challenge, so it stands for wallet, secret, site and time. */
export const numberOf = (challengeToken: string): string => sha256(challengeToken);

/** A pass for the usual 30 days, or for a shorter `ttl`; the short one says itself when it was given. */
export function issuePass(secret: string, wallet: string, now: number, ttl = PASS_TTL_MS): { token: string; pass: Pass } {
  const pass: Pass = { wallet, until: now + ttl, ...(ttl !== PASS_TTL_MS && { from: now }) };
  return { token: seal(secret, "pass", pass), pass };
}

export const issuedAt = (pass: Pass): number => pass.from ?? pass.until - PASS_TTL_MS;

/** The pass in a cookie, or null when it is missing, changed or over. */
export function readPass(secret: string, token: string | undefined, now: number): Pass | null {
  const pass = token ? (open(secret, "pass", token) as Pass | null) : null;
  return pass && now < pass.until ? pass : null;
}
