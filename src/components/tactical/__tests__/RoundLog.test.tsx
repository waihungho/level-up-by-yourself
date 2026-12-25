import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { RoundLog } from "../RoundLog";
import type { TacticalRound } from "@/lib/tactical/types";

const round = (n: number, r: Partial<TacticalRound>) =>
  ({ roundNumber: n, playerAction: "strike", opponentIntent: "", opponentAction: "Technical", countered: false, feint: false, ...r }) as TacticalRound;

const ROUNDS = [
  round(1, { playerAction: "strike", actionCategory: "Technical" }),
  round(2, { playerAction: "special", special: "Overclock" }),
  round(3, { playerAction: "guard" }),
  round(4, { playerAction: "stunned" }),
];

describe("RoundLog wording", () => {
  it('squad log speaks to the player: "You strike", "You use", "You guard", "You are stunned"', () => {
    render(<RoundLog rounds={ROUNDS} attackerName="You" defenderName="Enemy" />);
    const text = screen.getByRole("list", { name: "Round log" }).textContent;
    expect(text).toContain("You strike Technical");
    expect(text).toContain("You use Overclock");
    expect(text).toContain("You guard ·");
    expect(text).toContain("You are stunned");
    expect(text).not.toMatch(/You (strikes|uses|guards|is)/);
  });

  it("duel log keeps the agent's name with the matching verb", () => {
    render(<RoundLog rounds={ROUNDS} attackerName="Aldric" defenderName="Brakka" />);
    const text = screen.getByRole("list", { name: "Round log" }).textContent;
    expect(text).toContain("Aldric strikes Technical");
    expect(text).toContain("Aldric uses Overclock");
    expect(text).toContain("Aldric guards");
    expect(text).toContain("Aldric is stunned");
  });
});
