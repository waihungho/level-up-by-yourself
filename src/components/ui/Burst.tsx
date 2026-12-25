import type { CSSProperties } from "react";

const COLORS = ["var(--lu-accent)", "var(--lu-accent-2)", "var(--lu-good)", "var(--lu-gem)"];

/** Where each piece flies to: evenly around a circle, alternating near and far. */
const PIECES = Array.from({ length: 10 }, (_, i) => {
  const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
  const reach = i % 2 ? 30 : 44;
  return {
    dx: Math.round(Math.cos(angle) * reach),
    dy: Math.round(Math.sin(angle) * reach),
    rot: (i % 2 ? -1 : 1) * (120 + i * 24),
    color: COLORS[i % COLORS.length],
    round: i % 3 === 0,
  };
});

/**
 * A small burst of confetti for a good moment (task done, reward claimed). Purely decorative:
 * ten tiny pieces moved with transform/opacity, gone after 0.7 s. Place it inside a
 * `position: relative` parent, centred on the thing being celebrated; give it a new `key`
 * to play it again. Hidden when the phone asks for reduced motion.
 */
export function Burst({ className = "" }: { className?: string }) {
  return (
    <span className={`lu-burst pointer-events-none absolute left-1/2 top-1/2 ${className}`} aria-hidden="true">
      {PIECES.map((p, i) => (
        <i
          key={i}
          style={
            {
              "--dx": `${p.dx}px`,
              "--dy": `${p.dy}px`,
              "--rot": `${p.rot}deg`,
              background: p.color,
              borderRadius: p.round ? "50%" : "1px",
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}
