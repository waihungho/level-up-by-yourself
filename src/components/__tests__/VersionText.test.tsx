import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { VersionText } from "@/components/sign-in/VersionText";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

beforeEach(() => {
  vi.useFakeTimers();
  push.mockClear();
});
afterEach(() => vi.useRealTimers());

function tap(times: number, pauseMs: number) {
  for (let i = 0; i < times; i++) {
    fireEvent.click(screen.getByText("v1.0.0"));
    vi.advanceTimersByTime(pauseMs);
  }
}

it("opens the sign-in test after five quick taps, not after four and not after five slow ones", () => {
  render(<VersionText />);
  tap(4, 200);
  expect(push).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1000);
  tap(5, 1000);
  expect(push).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1000);
  tap(5, 200);
  expect(push).toHaveBeenCalledExactlyOnceWith("/sign-in-test");
});
