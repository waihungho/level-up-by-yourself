// @vitest-environment node
import { Keypair } from "@solana/web3.js";
import bs58 from "bs58";
import { NextRequest } from "next/server";
import nacl from "tweetnacl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sha256 } from "@/lib/sign-in/tokens";
import { POST as finish } from "./finish/route";
import { DELETE as signOut, GET as session } from "./session/route";
import { POST as start } from "./start/route";

const COOKIE = "__Host-levelup_pass";
const player = Keypair.generate();
const wallet = player.publicKey.toBase58();

function request(path: string, init: { method?: string; body?: object; headers?: Record<string, string> } = {}) {
  return new NextRequest(`https://game.test${path}`, {
    method: init.method ?? "POST",
    headers: { host: "game.test", origin: "https://game.test", ...init.headers },
    body: init.body && JSON.stringify(init.body),
  });
}

beforeEach(() => vi.stubEnv("SIGN_IN_SECRET", "made-up-server-secret-for-tests-only-0001"));
afterEach(() => vi.unstubAllEnvs());

async function signIn() {
  const s = await (await start(request("/api/sign-in/start", { body: { wallet, secretHash: sha256("page") } }))).json();
  const signature = bs58.encode(nacl.sign.detached(new TextEncoder().encode(s.text), player.secretKey));
  return finish(request("/api/sign-in/finish", { body: { challenge: s.challenge, secret: "page", way: "text", signature } }));
}

describe("/api/sign-in", () => {
  it("sets a cookie that scripts cannot read, only over https, for 30 days, and reads it back", async () => {
    const res = await signIn();
    expect(res.status).toBe(200);
    const header = res.headers.get("set-cookie") ?? "";
    for (const part of [`${COOKIE}=`, "HttpOnly", "Secure", "SameSite=lax", "Path=/", "Max-Age=2592000"]) expect(header).toContain(part);
    expect(header).not.toContain("Domain");
    expect(JSON.stringify(await res.clone().json())).not.toContain(res.cookies.get(COOKIE)!.value);

    const back = await session(request("/api/sign-in/session", { method: "GET", headers: { cookie: `${COOKIE}=${res.cookies.get(COOKIE)!.value}` } }));
    expect(back.headers.get("cache-control")).toBe("no-store");
    expect(await back.json()).toEqual({ ready: true, pass: { wallet, until: expect.any(Number) }, refuses: [] });
  });

  it("sets no cookie when the signature is wrong", async () => {
    const res = await finish(request("/api/sign-in/finish", { body: { challenge: "x", secret: "y", way: "text" } }));
    expect(res.status).toBe(401);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("signs out", async () => {
    const res = await signOut(request("/api/sign-in/session", { method: "DELETE" }));
    expect(res.headers.get("set-cookie")).toMatch(/__Host-levelup_pass=;.*Max-Age=0/);
  });

  it("refuses requests from another site", async () => {
    const headers = { origin: "https://evil.test" };
    for (const res of [await start(request("/api/sign-in/start", { body: {}, headers })), await finish(request("/api/sign-in/finish", { body: {}, headers })), await signOut(request("/api/sign-in/session", { method: "DELETE", headers }))]) {
      expect(res.status).toBe(403);
    }
  });

  it("says that it is not set up when the setting is missing or too short", async () => {
    for (const value of ["", "short"]) {
      vi.stubEnv("SIGN_IN_SECRET", value);
      expect(await (await session(request("/api/sign-in/session", { method: "GET", headers: { cookie: `${COOKIE}=x.y` } }))).json()).toEqual({ ready: false, pass: null, refuses: [] });
      const res = await start(request("/api/sign-in/start", { body: { wallet, secretHash: sha256("page") } }));
      expect([res.status, await res.json()]).toEqual([503, { error: "not_set_up" }]);
    }
  });

  it("survives a body that is not JSON", async () => {
    const res = await start(new NextRequest("https://game.test/api/sign-in/start", { method: "POST", body: "{", headers: { host: "game.test" } }));
    expect(res.status).toBe(400);
  });
});
