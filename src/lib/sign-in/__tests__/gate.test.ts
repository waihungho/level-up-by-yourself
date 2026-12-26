// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * All 15 routes that save, in all three positions of the switch, with every kind of pass. The wallets are
 * made up, the database is pretend, and the services behind the routes only note that they were called.
 */

const db = vi.hoisted(() => ({
  positions: {} as Record<string, string>,
  wallets: new Map<string, { passes_from: string | null }>(),
  counts: [] as Record<string, unknown>[],
  broken: new Set<string>(),
  reads: [] as string[],
}));
const saved = vi.hoisted(() => vi.fn(async () => ({ status: 200, body: { saved: true } })));

vi.mock("@/lib/supabase-admin", () => {
  const answer = (table: string, data: () => unknown) => {
    const result = () => (db.broken.has(table) ? { data: null, error: { message: `${table} is away` } } : { data: data(), error: null });
    const query = { abortSignal: () => query, maybeSingle: () => query, then: (ok: (r: unknown) => unknown) => Promise.resolve(result()).then(ok) };
    return query;
  };
  const client = {
    from: (table: string) => ({
      select: () => {
        db.reads.push(table);
        const rows = answer(table, () => Object.entries(db.positions).map(([step, position]) => ({ step, position })));
        return Object.assign(rows, { eq: (_: string, wallet: string) => answer(table, () => db.wallets.get(wallet) ?? null) });
      },
      upsert: ({ wallet }: { wallet: string }) => answer(table, () => void (db.wallets.has(wallet) || db.wallets.set(wallet, { passes_from: null }))),
    }),
    rpc: (_: string, { p_rows }: { p_rows: Record<string, unknown>[] }) => answer("counts", () => void db.counts.push(...p_rows)),
  };
  return { getAdminSupabase: () => client, getWriteClient: () => client };
});
vi.mock("@/lib/shop/shop-service", () => ({ buyItem: saved }));
vi.mock("@/lib/shop/gear-service", () => ({ upgradeGear: saved }));
vi.mock("@/lib/evolution-service", () => ({ evolveAgent: saved, getEvolution: saved }));
vi.mock("@/lib/summon-service", () => ({ summon: saved, completeDailyTask: saved }));
vi.mock("@/lib/tactical/squad-service", () => ({ putSquad: saved, getSquadView: saved }));
vi.mock("@/lib/expeditions/expedition-service", () => ({ startExpedition: saved, claimExpedition: saved }));
vi.mock("@/lib/life/life-service", () => ({ addHabit: saved, removeHabit: saved, startSession: saved, endSession: saved, checkIn: saved }));
vi.mock("@/lib/pass/pass-service", () => ({ checkIn: saved, claimPass: saved }));
vi.mock("@/lib/tactical/battle-service", () => ({ startBattle: saved, takeTurn: saved }));

import * as evolution from "@/app/api/agents/[id]/evolution/route";
import * as battleStart from "@/app/api/battle/start/route";
import * as battleTurn from "@/app/api/battle/turn/route";
import * as expeditionClaim from "@/app/api/expeditions/claim/route";
import * as expeditionStart from "@/app/api/expeditions/start/route";
import * as lifeCheckin from "@/app/api/life/checkin/route";
import * as lifeHabits from "@/app/api/life/habits/route";
import * as lifeSession from "@/app/api/life/session/route";
import * as passCheckin from "@/app/api/pass/checkin/route";
import * as passClaim from "@/app/api/pass/claim/route";
import * as shopBuy from "@/app/api/shop/buy/route";
import * as shopGear from "@/app/api/shop/gear/route";
import * as squad from "@/app/api/squad/route";
import * as summon from "@/app/api/summon/route";
import * as tasks from "@/app/api/tasks/complete/route";
import { DELETE as signOut, GET as session } from "@/app/api/sign-in/session/route";
import { forgetEverything } from "../gate-store";
import { PASS_COOKIE } from "../http";
import { PASS_TTL_MS } from "../shared";
import { PASS_HEADER, STEP_OF, STEPS, type Position, type SavingRoute } from "../steps";
import { issuePass } from "../tokens";

const SECRET = "made-up-server-secret-for-tests-only-0001";
const A = "WalletAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const B = "WalletBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB";
const DAY = 86_400_000;

type Handler = (req: NextRequest) => Promise<Response>;
const evolutionPost: Handler = (req) => evolution.POST(req, { params: Promise.resolve({ id: "a1" }) });
/** Every handler that saves: 15 routes, 17 methods. */
const HANDLERS: [string, SavingRoute, Handler][] = [
  ["shop/buy", "shop/buy", shopBuy.POST],
  ["shop/gear", "shop/gear", shopGear.POST],
  ["evolution", "evolution", evolutionPost],
  ["summon, free", "summon", summon.POST],
  ["squad", "squad", squad.PUT],
  ["expeditions/start", "expeditions/start", expeditionStart.POST],
  ["expeditions/claim", "expeditions/claim", expeditionClaim.POST],
  ["life/habits, add", "life/habits", lifeHabits.POST],
  ["life/habits, remove", "life/habits", lifeHabits.DELETE],
  ["life/session, start", "life/session", lifeSession.POST],
  ["life/session, end", "life/session", lifeSession.PATCH],
  ["life/checkin", "life/checkin", lifeCheckin.POST],
  ["pass/checkin", "pass/checkin", passCheckin.POST],
  ["pass/claim", "pass/claim", passClaim.POST],
  ["tasks/complete", "tasks/complete", tasks.POST],
  ["battle/start", "battle/start", battleStart.POST],
  ["battle/turn", "battle/turn", battleTurn.POST],
];

const passOf = (wallet: string, givenAt = Date.now()) => issuePass(SECRET, wallet, givenAt).token;
function broken(): string {
  const token = passOf(A);
  return `${token.slice(0, -2)}${token.endsWith("AA") ? "BB" : "AA"}`;
}
/** What the browser sends for A in each case, and how it is counted. */
const PASSES = {
  right: { token: () => passOf(A), kind: "own_pass" },
  none: { token: () => undefined, kind: "no_pass" },
  "of another wallet": { token: () => passOf(B), kind: "other_wallet" },
  "too old": { token: () => passOf(A, Date.now() - PASS_TTL_MS - 1), kind: "bad_pass" },
  // The browser drops the cookie; one that comes back empty is the same.
  "signed out": { token: () => "", kind: "no_pass" },
  broken: { token: broken, kind: "bad_pass" },
} as const;
type Case = keyof typeof PASSES;
const CASES = Object.keys(PASSES) as Case[];

function request(token: string | undefined, body: object = {}, header = false) {
  const headers: Record<string, string> = { host: "game.test" };
  if (token !== undefined) headers[header ? PASS_HEADER : "cookie"] = header ? token : `${PASS_COOKIE}=${token}`;
  return new NextRequest("https://game.test/api/x", { method: "POST", headers, body: JSON.stringify({ walletAddress: A, ...body }) });
}
const switchAll = (position: Position) => STEPS.forEach((s) => (db.positions[s] = position));
const settled = () => new Promise((r) => setTimeout(r, 0));

/** 200: saved. 401: refused, and nothing was saved. */
async function outcome(handler: Handler, req: NextRequest): Promise<number> {
  saved.mockClear();
  const res = await handler(req);
  expect(saved).toHaveBeenCalledTimes(res.status === 200 ? 1 : 0);
  if (res.status === 401) expect(await res.json()).toEqual({ error: "sign_in", message: "Please sign in" });
  return res.status;
}

beforeEach(() => {
  vi.stubEnv("SIGN_IN_SECRET", SECRET);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  db.positions = {};
  db.wallets.clear();
  db.counts = [];
  db.broken.clear();
  db.reads = [];
  forgetEverything();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("covers every route that saves", () => {
  expect(new Set(HANDLERS.map(([, route]) => route))).toEqual(new Set(Object.keys(STEP_OF)));
  expect(Object.keys(STEP_OF)).toHaveLength(15);
});

describe.each(HANDLERS)("%s", (_, route, handler) => {
  const always = route === "battle/turn";

  /** `signedInOnce`: A is in the table. Returns the outcome for every kind of pass. */
  async function all(position: Position, signedInOnce: boolean, breaks: string[] = []) {
    const out = {} as Record<Case, number>;
    for (const name of CASES) {
      forgetEverything();
      db.wallets.clear();
      if (signedInOnce) db.wallets.set(A, { passes_from: null });
      switchAll(position);
      db.broken = new Set(breaks);
      out[name] = await outcome(handler, request(PASSES[name].token()));
    }
    return out;
  }
  const everyone = Object.fromEntries(CASES.map((c) => [c, 200]));
  const onlyRight = always ? everyone : { ...Object.fromEntries(CASES.map((c) => [c, 401])), right: 200 };

  it('at "count" believes every request', async () => {
    expect(await all("count", true)).toEqual(everyone);
  });

  it('at "protect" accepts a wallet that signed in once only with its pass', async () => {
    expect(await all("protect", true)).toEqual(onlyRight);
  });

  it('at "protect" accepts all others as before, but never with the pass of another wallet', async () => {
    expect(await all("protect", false)).toEqual({ ...everyone, "of another wallet": always ? 200 : 401 });
  });

  it('at "only" accepts nothing but the right pass', async () => {
    expect(await all("only", false)).toEqual(onlyRight);
  });

  it("keeps nobody out when the switch cannot be read", async () => {
    expect(await all("only", true, ["levelup_sign_in_switch"])).toEqual(everyone);
  });

  it("does the same when the count table cannot be reached", async () => {
    expect(await all("count", true, ["counts"])).toEqual(everyone);
    expect(await all("only", true, ["counts"])).toEqual(onlyRight);
  });

  it("does not accept a pass that was ended", async () => {
    db.wallets.set(A, { passes_from: new Date(Date.now() - DAY).toISOString() });
    const old = passOf(A, Date.now() - 2 * DAY);
    for (const [position, expected] of [["count", 200], ["protect", always ? 200 : 401], ["only", always ? 200 : 401]] as const) {
      forgetEverything();
      switchAll(position);
      expect(await outcome(handler, request(old))).toBe(expected);
      expect(await outcome(handler, request(passOf(A)))).toBe(200);
    }
  });

  it("counts every request under its route", async () => {
    switchAll("count");
    for (const name of CASES) {
      db.counts = [];
      await outcome(handler, request(PASSES[name].token()));
      await settled();
      expect(db.counts).toEqual([{ route, [PASSES[name].kind]: 1 }]);
    }
  });
});

describe("the special cases", () => {
  it("never refuses a summon that is already paid", async () => {
    switchAll("only");
    expect(await outcome(summon.POST, request(undefined, { signature: "paid" }))).toBe(200);
    for (const signature of [null, "", 7]) expect(await outcome(summon.POST, request(undefined, { signature }))).toBe(401);
  });

  it("refuses a wallet that is not a text once a pass is needed", async () => {
    // The database would read ["WalletA…"] as WalletA….
    for (const position of ["protect", "only"] as const) {
      forgetEverything();
      switchAll(position);
      db.wallets.set(A, { passes_from: null });
      for (const walletAddress of [[A], { a: A }, "", undefined, 1]) expect(await outcome(shopBuy.POST, request(undefined, { walletAddress }))).toBe(400);
    }
  });

  it("switches each step alone", async () => {
    db.positions = { gems: "only", fights: "count" };
    expect(await outcome(shopBuy.POST, request(undefined))).toBe(401);
    expect(await outcome(battleStart.POST, request(undefined))).toBe(200);
    expect(await outcome(squad.PUT, request(undefined))).toBe(200);
  });

  it("changes nothing while SIGN_IN_SECRET is missing", async () => {
    vi.stubEnv("SIGN_IN_SECRET", "");
    switchAll("only");
    expect(await outcome(shopBuy.POST, request(undefined))).toBe(200);
    expect(db.reads).toEqual([]);
  });

  it('keeps nobody out when the table of wallets cannot be read at "protect"', async () => {
    switchAll("protect");
    db.wallets.set(A, { passes_from: null });
    db.broken.add("levelup_sign_in_wallets");
    expect(await outcome(shopBuy.POST, request(undefined))).toBe(200);
    expect(await outcome(shopBuy.POST, request(passOf(A)))).toBe(200);
  });

  it("accepts the pass in Cherry's header, and does not call that a sign-in", async () => {
    switchAll("only");
    expect(await outcome(shopBuy.POST, request(passOf(A), {}, true))).toBe(200);
    expect(await outcome(shopBuy.POST, request(passOf(B), {}, true))).toBe(401);
    forgetEverything();
    switchAll("protect");
    await outcome(shopBuy.POST, request(passOf(A), {}, true));
    await settled();
    expect(db.wallets.has(A)).toBe(false);
  });

  it('notes a wallet with a right pass at "protect" when the note is missing', async () => {
    switchAll("protect");
    await outcome(shopBuy.POST, request(passOf(A)));
    await settled();
    expect(db.wallets.has(A)).toBe(true);
    expect(await outcome(shopBuy.POST, request(undefined))).toBe(401);
  });
});

describe("the switch", () => {
  const reads = () => db.reads.filter((t) => t === "levelup_sign_in_switch").length;

  it("is read at most every 20 seconds, also while the database is away", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    for (const away of [false, true]) {
      forgetEverything();
      db.reads = [];
      db.broken = new Set(away ? ["levelup_sign_in_switch"] : []);
      for (let i = 0; i < 5; i++) await outcome(shopBuy.POST, request(undefined));
      vi.setSystemTime(Date.now() + 19_999);
      await outcome(shopBuy.POST, request(undefined));
      expect(reads()).toBe(1);
      vi.setSystemTime(Date.now() + 1);
      await outcome(shopBuy.POST, request(undefined));
      expect(reads()).toBe(2);
    }
  });

  it("asks the database once for many requests at the same time", async () => {
    await Promise.all(Array.from({ length: 10 }, () => shopBuy.POST(request(undefined))));
    expect(reads()).toBe(1);
  });

  it("keeps the last known position while it cannot be read, and follows a change", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    switchAll("only");
    expect(await outcome(shopBuy.POST, request(undefined))).toBe(401);
    switchAll("count");
    db.broken.add("levelup_sign_in_switch");
    vi.setSystemTime(Date.now() + 60 * 60_000);
    expect(await outcome(shopBuy.POST, request(undefined))).toBe(401);
    db.broken.clear();
    vi.setSystemTime(Date.now() + 60 * 60_000);
    expect(await outcome(shopBuy.POST, request(undefined))).toBe(200);
  });
});

describe("what the page is told", () => {
  const ask = async (token?: string, wallet = A) =>
    (await session(new NextRequest(`https://game.test/api/sign-in/session?wallet=${wallet}`, { headers: token ? { cookie: `${PASS_COOKIE}=${token}` } : {} }))).json();

  it("names the steps that would refuse this wallet right now", async () => {
    db.positions = { gems: "protect", fights: "only" };
    expect((await ask()).refuses).toEqual(["fights"]);
    expect((await ask(passOf(B))).refuses).toEqual(["gems", "fights"]);
    expect((await ask(passOf(A))).refuses).toEqual([]);
    forgetEverything();
    db.wallets.set(A, { passes_from: null });
    expect((await ask()).refuses).toEqual(["gems", "fights"]);
  });

  it("does not show a pass that was ended", async () => {
    switchAll("protect");
    db.wallets.set(A, { passes_from: new Date(Date.now() + 1000).toISOString() });
    expect(await ask(passOf(A))).toEqual({ ready: true, pass: null, refuses: [...STEPS] });
  });

  it("refuses the wallet that signed out on this device", async () => {
    switchAll("protect");
    db.wallets.set(A, { passes_from: null });
    const res = await signOut(new NextRequest("https://game.test/api/sign-in/session", { method: "DELETE" }));
    const left = res.cookies.get(PASS_COOKIE)?.value;
    expect(await outcome(shopBuy.POST, request(left))).toBe(401);
  });
});
