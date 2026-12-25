import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Like the real API: whatever is asked for, one response never holds more rows than this. */
const MAX_ROWS = 1000;

type Row = Record<string, unknown>;

const db = {
  tables: {} as Record<string, Row[]>,
  /** Read errors by table. */
  readErrors: {} as Record<string, { message: string }>,
  /** Agents whose stat updates reject, as a dropped connection would. */
  brokenAgents: new Set<string>(),
  increments: new Map<string, number[]>(),
  busy: new Map<string, number>(),
  mostAgentsAtOnce: 0,
};

class Query implements PromiseLike<{ data: Row[] | null; error: { message: string } | null }> {
  private filters: ((r: Row) => boolean)[] = [];
  private orderBy: string[] = [];
  private from = 0;
  private to = Infinity;
  constructor(private table: string) {}
  select() {
    return this;
  }
  overrideTypes() {
    return this;
  }
  eq(column: string, value: unknown) {
    this.filters.push((r) => r[column] === value);
    return this;
  }
  gt(column: string, value: string) {
    this.filters.push((r) => String(r[column]) > value);
    return this;
  }
  order(column: string) {
    this.orderBy.push(column);
    return this;
  }
  range(from: number, to: number) {
    this.from = from;
    this.to = to;
    return this;
  }
  async insert(row: Row) {
    db.tables[this.table].push({ id: `new-${db.tables[this.table].length}`, ...row });
    return { error: null };
  }
  private run() {
    const error = db.readErrors[this.table];
    if (error) return { data: null, error };
    const compare = (a: Row, b: Row) => {
      for (const c of this.orderBy) {
        const order = String(a[c]).localeCompare(String(b[c]));
        if (order) return order;
      }
      return 0;
    };
    // Rows that tie in the requested order come back in any order, different for each request.
    const rows = db.tables[this.table].filter((r) => this.filters.every((f) => f(r)));
    if (this.from % (2 * MAX_ROWS)) rows.reverse();
    const end = Math.min(this.to + 1, this.from + MAX_ROWS);
    return { data: rows.sort(compare).slice(this.from, end), error: null };
  }
  then<A, B>(
    onOk?: ((v: { data: Row[] | null; error: { message: string } | null }) => A | PromiseLike<A>) | null,
    onError?: ((e: unknown) => B | PromiseLike<B>) | null
  ) {
    return Promise.resolve(this.run()).then(onOk, onError);
  }
}

const client = {
  from: (table: string) => new Query(table),
  async rpc(name: string, args: { p_agent_id: string; p_dimension_id: number }) {
    expect(name).toBe("levelup_increment_dimension");
    const id = args.p_agent_id;
    if (db.brokenAgents.has(id)) throw new Error("connection lost");
    db.increments.set(id, [...(db.increments.get(id) ?? []), args.p_dimension_id]);
    db.busy.set(id, (db.busy.get(id) ?? 0) + 1);
    db.mostAgentsAtOnce = Math.max(db.mostAgentsAtOnce, db.busy.size);
    await Promise.resolve();
    const left = db.busy.get(id)! - 1;
    if (left) db.busy.set(id, left);
    else db.busy.delete(id);
    return { error: null };
  },
};

vi.mock("@supabase/supabase-js", () => ({ createClient: () => client }));

import { runDailyGrowth } from "../daily-growth";

const TODAY = "2026-12-26";
const agentId = (n: number) => `agent-${String(n).padStart(5, "0")}`;

/** `count` agents, four per player; those `grownToday` picks already have a log row for today. */
function seed(count: number, grownToday: (n: number) => boolean = () => false) {
  const numbers = Array.from({ length: count }, (_, n) => n);
  db.tables = {
    levelup_agents: numbers.map((n) => ({
      id: agentId(n),
      name: `Agent ${n}`,
      role: "medieval",
      player_id: `player-${Math.floor(n / 4)}`,
      levelup_players: { ability_score: 0 },
    })),
    levelup_growth_logs: numbers.flatMap((n) => [
      { id: `old-${n}`, agent_id: agentId(n), date: "2026-12-25" },
      ...(grownToday(n) ? [{ id: `log-${n}`, agent_id: agentId(n), date: TODAY }] : []),
    ]),
    levelup_agent_buffs: [],
  };
}

const todaysLogs = () => db.tables.levelup_growth_logs.filter((r) => r.date === TODAY).map((r) => r.agent_id as string);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(`${TODAY}T00:00:05Z`), toFake: ["Date"] });
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.example.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-key");
  // Every dimension grows, so no agent is skipped by chance.
  vi.spyOn(Math, "random").mockReturnValue(0.01);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  db.readErrors = {};
  db.brokenAgents = new Set();
  db.increments = new Map();
  db.busy = new Map();
  db.mostAgentsAtOnce = 0;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("runDailyGrowth", () => {
  it("grows each of 2,300 agents exactly once, and those already grown today not at all", async () => {
    // Half of them, so that today's log is longer than one response too.
    const grownToday = (n: number) => n % 2 === 0;
    seed(2300, grownToday);

    await runDailyGrowth();

    const expected = Array.from({ length: 2300 }, (_, n) => n).filter((n) => !grownToday(n)).map(agentId);
    expect([...db.increments.keys()].sort()).toEqual(expected);
    for (const dims of db.increments.values()) expect(new Set(dims).size).toBe(dims.length);
    expect(todaysLogs()).toHaveLength(2300);
    expect(new Set(todaysLogs()).size).toBe(2300);
  });

  it("changes nothing when run again on the same day", async () => {
    seed(2300);
    await runDailyGrowth();
    expect(db.increments.size).toBe(2300);
    db.increments.clear();

    await runDailyGrowth();
    expect(db.increments.size).toBe(0);
  });

  it.each([
    ["today's log", "levelup_growth_logs", "Failed to fetch today's growth logs: timeout"],
    ["the agents", "levelup_agents", "Failed to fetch agents: timeout"],
  ])("stops before anything grows when reading %s fails", async (_, table, message) => {
    seed(20);
    db.readErrors[table] = { message: "timeout" };

    await expect(runDailyGrowth()).rejects.toThrow(message);
    expect(db.increments.size).toBe(0);
    expect(todaysLogs()).toEqual([]);
  });

  it("works on several agents at a time, and a fault with one does not stop the others", async () => {
    seed(40);
    db.brokenAgents.add(agentId(3));

    await runDailyGrowth();

    expect(db.increments.size).toBe(39);
    expect(todaysLogs()).toHaveLength(39);
    expect(todaysLogs()).not.toContain(agentId(3));
    expect(db.mostAgentsAtOnce).toBeGreaterThan(1);
    expect(db.mostAgentsAtOnce).toBeLessThanOrEqual(8);
  });
});
