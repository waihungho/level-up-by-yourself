"use client";
import { useSyncExternalStore } from "react";

/**
 * TEMPORARY look switch, used while the owner chooses between three candidate looks.
 * `null` is today's look. Open any page with `?look=a|b|c` to pick one (kept in
 * localStorage), `?look=0` to go back. Delete this file once a look is chosen.
 */
export type Look = "a" | "b" | "c";

const KEY = "lu_look";
const EVENT = "lu-look-change";

export const LOOKS: { id: Look; name: string }[] = [
  { id: "a", name: "Lantern Camp" },
  { id: "b", name: "Sunny Meadow" },
  { id: "c", name: "Pixel Arcade" },
];

function isLook(v: string | null): v is Look {
  return v === "a" || v === "b" || v === "c";
}

function read(): Look | null {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("look");
    if (fromUrl !== null) {
      if (isLook(fromUrl)) localStorage.setItem(KEY, fromUrl);
      else localStorage.removeItem(KEY);
    }
    const stored = localStorage.getItem(KEY);
    return isLook(stored) ? stored : null;
  } catch {
    return null;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function setLook(look: Look | null) {
  try {
    if (look) localStorage.setItem(KEY, look);
    else localStorage.removeItem(KEY);
    // A stale ?look= in the address bar would win over the stored value on the next read.
    const url = new URL(window.location.href);
    if (url.searchParams.has("look")) {
      url.searchParams.delete("look");
      window.history.replaceState(window.history.state, "", url);
    }
  } catch {
    // storage unavailable: the switch does nothing
  }
  window.dispatchEvent(new Event(EVENT));
}

/** The chosen candidate look, or null for today's look (always null on the server). */
export function useLook(): Look | null {
  return useSyncExternalStore(subscribe, read, () => null);
}
