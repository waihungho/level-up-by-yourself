import { isInsideCherry } from "@cherrydotfun/miniapp-sdk";

const SESSION_KEY = "levelup:cherry-host";
const CHERRY_ORIGIN = /^https:\/\/([a-z0-9-]+\.)*cherry\.fun$/i;

function framedByCherry(): boolean {
  if (window.self === window.top) return false;
  const ancestors = window.location.ancestorOrigins;
  if (ancestors && ancestors.length > 0) return CHERRY_ORIGIN.test(ancestors[ancestors.length - 1]);
  try {
    return CHERRY_ORIGIN.test(new URL(document.referrer).origin);
  } catch {
    return false;
  }
}

/**
 * True when the game runs as a Cherry mini app. The SDK's loose detection treats any frame or
 * React Native WebView as Cherry, which would catch our own Seeker app (`__MOBILE_BRIDGE__`), so we
 * accept only Cherry's own signals: its injected globals or `cherry_embed=1` (strict SDK check),
 * the `cherry_lang` / `cherry_theme` launch parameters, or a frame whose top origin is cherry.fun.
 * The launch parameters are gone after the first client-side navigation, so the answer is kept for
 * the tab's session.
 */
export function detectCherryHost(): boolean {
  if (typeof window === "undefined") return false;
  if (window.__MOBILE_BRIDGE__) return false;
  try {
    if (sessionStorage.getItem(SESSION_KEY) === "1") return true;
  } catch {
    /* storage blocked in a third-party frame: fall through to the live checks */
  }
  const params = new URLSearchParams(window.location.search);
  const cherry =
    isInsideCherry({ strict: true }) ||
    params.has("cherry_lang") ||
    params.has("cherry_theme") ||
    framedByCherry();
  if (cherry) {
    try {
      sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      /* ignore */
    }
  }
  return cherry;
}
