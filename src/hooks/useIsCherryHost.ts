"use client";
import { useSyncExternalStore } from "react";
import { detectCherryHost } from "@/lib/cherry/env";

const noSubscribe = () => () => {};

/** True inside the Cherry app; false during server render and hydration. */
export function useIsCherryHost(): boolean {
  return useSyncExternalStore(noSubscribe, detectCherryHost, () => false);
}
