import "@testing-library/jest-dom";
import { vi } from "vitest";

// The tests of the game's parts send their requests without the sign-in question in front of them.
// The question has its own tests, which take this away again with vi.unmock().
vi.mock(import("@/lib/sign-in/ask"), async (original) => {
  const real = await original();
  return { ...real, sessionFor: async () => null, savingFetch: (wallet, url, init) => real.savingFetch(wallet, url, init) };
});
