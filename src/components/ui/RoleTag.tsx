import type { RoleCategory } from "@/lib/types";

/** Dark ink on a light tone: each era tag has a contrast of 8:1 or better. */
const TONE: Record<RoleCategory, string> = {
  future: "tone-sky",
  modern: "tone-grape",
  medieval: "tone-amber",
};

/** The era of an agent (future, modern, medieval) as a small coloured tag. */
export function RoleTag({ role, className = "" }: { role: RoleCategory; className?: string }) {
  return <span className={`lu-tag ${TONE[role]} ${className}`}>{role}</span>;
}
