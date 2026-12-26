import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Pass } from "@/lib/sign-in/shared";
import type { Step } from "@/lib/sign-in/steps";

/* The question, from the first tap to the action that goes on, with a pretend wallet and a pretend server. */

vi.unmock("@/lib/sign-in/ask");

const A = "WalletAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const B = "WalletBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB";
const DAY = 86_400_000;

const page = vi.hoisted(() => ({ path: "/shop", cherry: false }));
const wallet = vi.hoisted(() => ({ connected: "", signMessage: undefined as unknown, sendTransaction: undefined as unknown }));
vi.mock("next/navigation", () => ({ usePathname: () => page.path }));
vi.mock("@/lib/cherry/env", () => ({ detectCherryHost: () => page.cherry }));
vi.mock("@/hooks/useIsCherryHost", () => ({ useIsCherryHost: () => page.cherry }));
vi.mock("@/lib/sign-in/transaction", () => ({ buildSignInTransaction: async () => ({}) }));
vi.mock("@/hooks/useUnifiedWallet", () => ({
  useUnifiedWallet: () => ({ publicKey: { toBase58: () => wallet.connected }, connection: {}, signMessage: wallet.signMessage, sendTransaction: wallet.sendTransaction }),
}));

/** The server: what it knows, and what it was asked. */
const server = { ready: true, pass: null as Pass | null, refuses: [] as Step[], refuseSaves: false, away: false };
let calls: string[] = [];

function answer(url: string, method: string): Response {
  if (url.startsWith("/api/sign-in/session")) {
    if (method === "DELETE") server.pass = null;
    return Response.json({ ready: server.ready, pass: server.pass, refuses: server.pass?.wallet === wallet.connected ? [] : server.refuses });
  }
  if (url === "/api/sign-in/start") return Response.json({ challenge: "c", number: "n", text: "t" });
  if (url === "/api/sign-in/finish") {
    server.pass = { wallet: wallet.connected, until: Date.now() + 30 * DAY };
    server.refuseSaves = false;
    return Response.json({ status: "ok", pass: server.pass });
  }
  return server.refuseSaves ? Response.json({ error: "sign_in" }, { status: 401 }) : Response.json({ saved: true });
}
const saves = () => calls.filter((c) => !c.includes("/api/sign-in/")).length;
const sessions = () => calls.filter((c) => c.startsWith("GET /api/sign-in/session")).length;

// Fresh modules for every test: they remember who is signed in.
let ask: typeof import("@/lib/sign-in/ask");
let view: ReturnType<typeof render>;
let Host: typeof import("../SignInHost").SignInHost;

beforeEach(async () => {
  vi.resetModules();
  localStorage.clear();
  calls = [];
  Object.assign(server, { ready: true, pass: null, refuses: [], refuseSaves: false, away: false });
  Object.assign(page, { path: "/shop", cherry: false });
  Object.assign(wallet, { connected: A, signMessage: undefined, sendTransaction: vi.fn(async () => "signature") });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? "GET"} ${url}`);
    if (server.away && url.startsWith("/api/sign-in/")) throw new TypeError("Failed to fetch");
    return answer(url, init?.method ?? "GET");
  });
  ask = await import("@/lib/sign-in/ask");
  Host = (await import("../SignInHost")).SignInHost;
  view = render(<Host />);
});
afterEach(() => {
  cleanup();
  document.querySelector(".lu-toast")?.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const BUY = { step: "gems", about: "buy", label: "Mental Elixir → Bram" } as const;
/** A tap on "buy". `status` stays undefined while the question is open. */
function buy(forWallet = A) {
  const tap = { status: undefined as number | undefined, done: Promise.resolve() };
  tap.done = ask.savingFetch(forWallet, "/api/shop/buy", { method: "POST" }, BUY).then((res) => void (tap.status = res.status));
  return tap;
}
const dialog = (name: string) => screen.findByRole("dialog", { name });
async function press(name: string) {
  const button = await screen.findByRole("button", { name });
  await act(async () => void fireEvent.click(button));
}
const noDialog = () => expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

describe("the question", () => {
  it("opens at the first action that saves, signs in, and the action goes on by itself; then never again", async () => {
    const tap = buy();
    const box = await dialog("Sign in once a month");
    expect(box).toHaveTextContent("This keeps others from spending your gems.");
    expect(box).toHaveTextContent("You pay the game nothing, only a network fee below 1 cent.");
    expect(box).toHaveTextContent("Goes on by itselfMental Elixir → Bram");
    expect(saves()).toBe(0);
    await press("Sign in");
    await tap.done;
    expect(tap.status).toBe(200);
    expect(saves()).toBe(1);
    expect(wallet.sendTransaction).toHaveBeenCalledTimes(1);
    noDialog();
    expect(screen.getByRole("status")).toHaveTextContent(/^Signed in until \d+ \w+$/);

    const next = buy();
    await next.done;
    expect(next.status).toBe(200);
    noDialog();
  });

  it("uses the free signature where the wallet offers it, and says so", async () => {
    const signMessage = vi.fn(async () => new Uint8Array(64));
    wallet.signMessage = signMessage;
    view.rerender(<Host />);
    const tap = buy();
    expect(await dialog("Sign in once a month")).toHaveTextContent("It is free and moves no money.");
    await press("Sign in");
    await tap.done;
    expect(signMessage).toHaveBeenCalledTimes(1);
    expect(wallet.sendTransaction).not.toHaveBeenCalled();
  });

  it('"Not now" lets the action go on, and the question comes back the next day', async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 28, 22, 0) });
    const tap = buy();
    await press("Not now");
    await tap.done;
    expect(tap.status).toBe(200);
    vi.setSystemTime(new Date(2026, 11, 28, 23, 59));
    await buy().done;
    noDialog();
    expect(saves()).toBe(2);
    vi.setSystemTime(new Date(2026, 11, 29, 0, 1));
    const next = buy();
    await dialog("Sign in once a month");
    await press("Not now");
    await next.done;
    expect(saves()).toBe(3);
  });

  it('where the server would refuse, "Not now" says what waits, and nothing is sent', async () => {
    server.refuses = ["gems", "fights"];
    const tap = buy();
    await press("Not now");
    const box = await dialog("No problem");
    expect(box).toHaveTextContent("You can still look at everything and pay with SOL.");
    expect(box).toHaveTextContent("Gems and fights wait until you sign in.");
    await press("OK");
    await tap.done;
    expect([tap.status, saves()]).toEqual([401, 0]);
    // The next tap asks again, also on the same day.
    const next = buy();
    await dialog("Sign in once a month");
    await press("Sign in");
    await next.done;
    expect(next.status).toBe(200);
  });

  it("asks and sends again when the server refuses after all", async () => {
    server.pass = { wallet: A, until: Date.now() + DAY };
    server.refuseSaves = true;
    const tap = buy();
    await dialog("Sign in once a month");
    await press("Sign in");
    await tap.done;
    expect([tap.status, saves()]).toEqual([200, 2]);
  });

  it("another wallet: names both", async () => {
    server.pass = { wallet: B, until: Date.now() + DAY };
    const tap = buy();
    expect(await dialog("Another wallet")).toHaveTextContent("You signed in with Wall…BBBB, but now Wall…AAAA is connected.");
    await press("Sign in with Wall…AAAA");
    await tap.done;
    expect(tap.status).toBe(200);
  });

  it("a month later: says that the month is over", async () => {
    localStorage.setItem("levelup:sign-in", JSON.stringify({ last: { wallet: A, until: Date.now() - 1 } }));
    const tap = buy();
    expect(await dialog("Your month is over")).toHaveTextContent("Sign in again and your purchase goes on.");
    await press("Sign in");
    await tap.done;
    expect(tap.status).toBe(200);
  });

  it("a wallet that says no: nothing was bought, and a second try works", async () => {
    wallet.sendTransaction = vi.fn().mockRejectedValueOnce(new Error("User rejected the request.")).mockResolvedValue("signature");
    view.rerender(<Host />);
    const tap = buy();
    await press("Sign in");
    const box = await dialog("That did not work");
    expect(box).toHaveTextContent("Your wallet said no or did not answer.");
    expect(box).toHaveTextContent("Nothing was bought, and you still have all your gems.");
    expect(saves()).toBe(0);
    await press("Try again");
    await tap.done;
    expect(tap.status).toBe(200);
  });

  it("a silent wallet: after 20 seconds the player can leave, and a late answer does no harm", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let late: (signature: string) => void = () => {};
    wallet.sendTransaction = () => new Promise<string>((r) => (late = r));
    view.rerender(<Host />);
    const tap = buy();
    await press("Sign in");
    await dialog("One moment…");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    await act(async () => void (await vi.advanceTimersByTimeAsync(20_000)));
    await press("Not now");
    await tap.done;
    expect([tap.status, saves()]).toEqual([200, 1]);
    await act(async () => late("signature"));
    noDialog();
    expect(saves()).toBe(1);
  });

  it("keeps the reader and the keyboard inside, and Escape is Not now", async () => {
    const tap = buy();
    const box = await dialog("Sign in once a month");
    await waitFor(() => expect(box).toHaveFocus());
    fireEvent.keyDown(box, { key: "Tab" });
    expect(screen.getByRole("button", { name: "Sign in" })).toHaveFocus();
    screen.getByRole("button", { name: "Not now" }).focus();
    fireEvent.keyDown(document.activeElement!, { key: "Tab" });
    expect(screen.getByRole("button", { name: "Sign in" })).toHaveFocus();
    await act(async () => void fireEvent.keyDown(box, { key: "Escape" }));
    await tap.done;
    expect(tap.status).toBe(200);
  });

  it("two taps wait for the same question", async () => {
    const taps = [buy(), buy()];
    await dialog("Sign in once a month");
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    await press("Sign in");
    await Promise.all(taps.map((t) => t.done));
    expect(wallet.sendTransaction).toHaveBeenCalledTimes(1);
    expect(saves()).toBe(2);
  });

  it("leaving the page drops the question and the action", async () => {
    const tap = buy();
    await dialog("Sign in once a month");
    page.path = "/dashboard";
    await act(async () => view.rerender(<Host />));
    await tap.done;
    expect([tap.status, saves()]).toEqual([401, 0]);
    noDialog();
  });
});

describe("no question", () => {
  it("for requests that run by themselves", async () => {
    const res = await ask.savingFetch(A, "/api/pass/checkin", { method: "POST" });
    expect(res.status).toBe(200);
    server.refuseSaves = true;
    expect((await ask.savingFetch(A, "/api/battle/turn", { method: "POST" })).status).toBe(401);
    noDialog();
    expect(sessions()).toBe(0);
  });

  it("while signing in is not set up, or the server does not say", async () => {
    server.ready = false;
    await buy().done;
    server.away = true;
    await buy(B).done;
    noDialog();
    expect(saves()).toBe(2);
  });

  it("inside Cherry: the proof goes along as a header", async () => {
    page.cherry = true;
    const headers: (string | null)[] = [];
    vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
      headers.push(new Headers(init.headers).get("x-levelup-pass"));
      return Response.json({});
    });
    const { keepCherryPass } = await import("@/lib/sign-in/cherry-pass");
    const early = buy();
    keepCherryPass({ wallet: A, token: "proof" });
    await early.done;
    await buy(B).done;
    expect(headers).toEqual(["proof", null]);
    noDialog();
  });
});

describe("My account on Home", () => {
  it("signs in and out", async () => {
    const { SignInAccount } = await import("../SignInAccount");
    render(<SignInAccount wallet={A} />);
    expect(await screen.findByText("Not signed in")).toBeInTheDocument();
    await press("Sign in");
    const box = await dialog("Sign in once a month");
    expect(box).not.toHaveTextContent("Goes on by itself");
    await act(async () => void fireEvent.click(box.querySelector("button")!));
    expect(await screen.findByText(/Signed in until/, { selector: "p" })).toBeInTheDocument();
    await press("Sign out");
    expect(await screen.findByText("Not signed in")).toBeInTheDocument();
    expect(document.querySelector(".lu-toast")).toHaveTextContent("Signed out on this device");
    expect(calls).toContain("DELETE /api/sign-in/session");
  });

  it("is not there while signing in is not set up", async () => {
    server.ready = false;
    const { SignInAccount } = await import("../SignInAccount");
    render(<SignInAccount wallet={A} />);
    await waitFor(() => expect(sessions()).toBe(1));
    expect(screen.queryByText("My account")).not.toBeInTheDocument();
  });
});
