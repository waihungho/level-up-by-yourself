"use client";
import { useRef } from "react";
import { useRouter } from "next/navigation";

const TAPS = 5;
const MAX_PAUSE_MS = 800;

/**
 * The version on the start page. Five quick taps open the sign-in test: the phone app has no address
 * bar. Not a <Link>, because that would load the test page's code for everybody.
 */
export function VersionText() {
  const router = useRouter();
  const taps = useRef({ count: 0, last: 0 });

  function tap() {
    const now = Date.now();
    const count = now - taps.current.last <= MAX_PAUSE_MS ? taps.current.count + 1 : 1;
    taps.current = { count: count === TAPS ? 0 : count, last: now };
    if (count === TAPS) router.push("/sign-in-test");
  }

  // The padding makes it easier to hit and is taken back by the margins, so nothing moves.
  return (
    <p onClick={tap} className="text-lu-dim text-[12px] mt-4 -mb-4 p-4 select-none" style={{ touchAction: "manipulation" }}>
      v1.0.0
    </p>
  );
}
