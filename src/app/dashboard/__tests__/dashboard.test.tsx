import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { DAILY_TASKS } from "@/lib/constants";

/**
 * The home screen was redrawn. These tests pin the three pieces of player-facing logic that
 * moved with it: the donate button, the daily Season Pass check-in and the daily tasks.
 */
const m = vi.hoisted(() => ({
  game: { player: null as null | { id: string; walletAddress: string; abilityScore: number }, agents: [], loading: false, refreshPlayer: vi.fn() },
  wallet: { publicKey: { toBase58: () => "WALLET" } as unknown, connected: true, sendTransaction: vi.fn(), connection: { rpc: "conn" } },
  supabase: { configured: false },
  createPaymentTransaction: vi.fn(),
  confirmTransaction: vi.fn(),
  checkInOncePerDay: vi.fn(),
  completeTask: vi.fn(),
  getCompletedTasksToday: vi.fn(),
  push: vi.fn(),
  calls: [] as string[],
}));

vi.mock("@/components/GameProvider", () => ({ useGame: () => m.game }));
vi.mock("@/hooks/useUnifiedWallet", () => ({ useUnifiedWallet: () => m.wallet }));
vi.mock("@/lib/sol-payment", () => ({ createPaymentTransaction: m.createPaymentTransaction, confirmTransaction: m.confirmTransaction }));
vi.mock("@/lib/pass/checkin-client", () => ({ checkInOncePerDay: m.checkInOncePerDay }));
vi.mock("@/lib/db", () => ({ completeTask: m.completeTask, getCompletedTasksToday: m.getCompletedTasksToday }));
vi.mock("@/lib/supabase", () => ({
  get isSupabaseConfigured() {
    return m.supabase.configured;
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: m.push }) }));
// Parts of the page with their own data and tests; not what is under test here.
vi.mock("@/components/RaidBanner", () => ({ RaidBanner: () => null }));
vi.mock("@/components/WhatsNewBanner", () => ({ WhatsNewBanner: () => null }));
vi.mock("@/components/EventBanner", () => ({ EventBanner: () => null }));
vi.mock("@/components/GemChip", () => ({ GemChip: () => null }));
vi.mock("@/components/CherryLegalLinks", () => ({ CherryLegalLinks: () => null }));
vi.mock("@/components/room/AgentScene", () => ({ AgentScene: () => null }));

import Dashboard from "../page";

const PLAYER = { id: "player-1", walletAddress: "WALLET", abilityScore: 7 };
const TASK = DAILY_TASKS[0];

beforeEach(() => {
  m.calls.length = 0;
  m.game = { player: PLAYER, agents: [], loading: false, refreshPlayer: vi.fn(async () => void m.calls.push("refreshPlayer")) };
  m.wallet.connected = true;
  m.wallet.sendTransaction = vi.fn(async () => (m.calls.push("send"), "SIG"));
  m.supabase.configured = false;
  m.createPaymentTransaction.mockReset().mockImplementation(async () => (m.calls.push("create"), { tx: 1 }));
  m.confirmTransaction.mockReset().mockImplementation(async () => (m.calls.push("confirm"), true));
  m.checkInOncePerDay.mockReset();
  m.completeTask.mockReset().mockImplementation(async () => void m.calls.push("completeTask"));
  m.getCompletedTasksToday.mockReset().mockImplementation(async () => (m.calls.push("load"), []));
  m.push.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("home: donate button", () => {
  it("pays 0.05 SOL with the same three calls, in order, and says thanks", async () => {
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Donate 0.05 SOL" }));
    expect(await screen.findByText("Thank you for your support!")).toBeInTheDocument();

    expect(m.createPaymentTransaction).toHaveBeenCalledTimes(1);
    expect(m.createPaymentTransaction).toHaveBeenCalledWith(m.wallet.connection, m.wallet.publicKey, 0.05);
    expect(m.wallet.sendTransaction).toHaveBeenCalledWith({ tx: 1 }, m.wallet.connection);
    expect(m.confirmTransaction).toHaveBeenCalledWith(m.wallet.connection, "SIG");
    expect(m.calls.filter((c) => ["create", "send", "confirm"].includes(c))).toEqual(["create", "send", "confirm"]);
  });

  it("is locked while a payment runs, so a second tap pays nothing", async () => {
    let finish: (v: string) => void = () => {};
    m.wallet.sendTransaction = vi.fn(() => new Promise<string>((r) => (finish = r)));
    render(<Dashboard />);
    const button = screen.getByRole("button", { name: "Donate 0.05 SOL" });
    fireEvent.click(button);
    await waitFor(() => expect(button).toBeDisabled());
    expect(button).toHaveTextContent("Processing...");
    fireEvent.click(button);
    finish("SIG");
    await screen.findByText("Thank you for your support!");
    expect(m.createPaymentTransaction).toHaveBeenCalledTimes(1);
  });

  it("shows the failure line when the wallet refuses", async () => {
    m.wallet.sendTransaction = vi.fn(async () => {
      throw new Error("rejected");
    });
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Donate 0.05 SOL" }));
    expect(await screen.findByText("Transaction failed. Please try again.")).toBeInTheDocument();
    expect(m.confirmTransaction).not.toHaveBeenCalled();
  });

  it("is not shown without a connected wallet", async () => {
    m.wallet.connected = false;
    render(<Dashboard />);
    expect(screen.queryByRole("button", { name: /Donate/ })).not.toBeInTheDocument();
    await act(async () => {}); // let the task list finish loading
  });
});

describe("home: daily Season Pass check-in", () => {
  it("fires once with the player's wallet, and not again on a redraw", async () => {
    const { rerender } = render(<Dashboard />);
    await waitFor(() => expect(m.checkInOncePerDay).toHaveBeenCalledTimes(1));
    expect(m.checkInOncePerDay).toHaveBeenCalledWith("WALLET");
    m.game = { ...m.game, player: { ...PLAYER, abilityScore: 12 } };
    rerender(<Dashboard />);
    await act(async () => {}); // let the task list finish loading
    expect(m.checkInOncePerDay).toHaveBeenCalledTimes(1);
  });

  it("does not fire without a player, and sends the visitor to the landing page", async () => {
    m.game = { ...m.game, player: null };
    render(<Dashboard />);
    await waitFor(() => expect(m.push).toHaveBeenCalledWith("/"));
    expect(m.checkInOncePerDay).not.toHaveBeenCalled();
  });
});

describe("home: daily tasks", () => {
  it("loads today's finished tasks for the player and locks them", async () => {
    m.getCompletedTasksToday.mockImplementation(async () => [TASK.name]);
    render(<Dashboard />);
    await waitFor(() => expect(screen.getByRole("button", { name: new RegExp(TASK.name) })).toBeDisabled());
    expect(m.getCompletedTasksToday).toHaveBeenCalledWith("player-1");
    expect(screen.getByText(`1 of ${DAILY_TASKS.length}`)).toBeInTheDocument();
  });

  it("lists every task with its points", async () => {
    render(<Dashboard />);
    await waitFor(() => expect(m.getCompletedTasksToday).toHaveBeenCalled());
    for (const task of DAILY_TASKS) {
      expect(screen.getByRole("button", { name: new RegExp(task.name) })).toHaveTextContent(`+${task.abilityPoints}`);
    }
  });

  it("without a database: load, then completeTask, then refreshPlayer", async () => {
    render(<Dashboard />);
    await waitFor(() => expect(m.getCompletedTasksToday).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: new RegExp(TASK.name) }));
    await waitFor(() => expect(m.game.refreshPlayer).toHaveBeenCalledTimes(1));
    expect(m.completeTask).toHaveBeenCalledWith("player-1", TASK.name);
    expect(m.calls).toEqual(["load", "completeTask", "refreshPlayer"]);
    expect(screen.getByRole("button", { name: new RegExp(TASK.name) })).toBeDisabled();
  });

  it("with a database: one POST to /api/tasks/complete, then refreshPlayer; the browser grants nothing itself", async () => {
    m.supabase.configured = true;
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({}) }));
    vi.stubGlobal("fetch", fetchMock);
    render(<Dashboard />);
    await waitFor(() => expect(m.getCompletedTasksToday).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: new RegExp(TASK.name) }));
    await waitFor(() => expect(m.game.refreshPlayer).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("/api/tasks/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ walletAddress: "WALLET", taskName: TASK.name }),
    });
    expect(m.completeTask).not.toHaveBeenCalled();
  });

  it("shows the error and leaves the task open when the server refuses", async () => {
    m.supabase.configured = true;
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => ({ error: "nope" }) })));
    render(<Dashboard />);
    await waitFor(() => expect(m.getCompletedTasksToday).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: new RegExp(TASK.name) }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Failed to complete task");
    expect(screen.getByRole("button", { name: new RegExp(TASK.name) })).toBeEnabled();
    expect(m.game.refreshPlayer).not.toHaveBeenCalled();
  });
});
