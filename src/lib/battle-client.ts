import { savingFetch, SIGN_IN_FIRST } from "@/lib/sign-in/ask";

/** Client helper for POST /api/battle/start; resolves to the session payload or an error code. `label` names the fight in the sign-in question. */
export async function postStart<T>(body: { walletAddress: string } & Record<string, unknown>, label: string): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await savingFetch(body.walletAddress, "/api/battle/start", { method: "POST", body: JSON.stringify(body) }, { step: "fights", about: "fight", label });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.error ?? "internal" };
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, error: "network" };
  }
}

export const GENERIC_START_ERROR = "Something went wrong. Please try again.";
export const NETWORK_ERROR = "Network error. Please try again.";
export { SIGN_IN_FIRST };
