import type { CSSProperties, ReactNode } from "react";

/**
 * The backdrop of the agents' home on the dashboard, drawn here (no image files).
 * It is one static SVG (painted once) plus a few small moving pieces. The moving pieces
 * are separate elements animated with transform/opacity only, so the phone's compositor
 * moves them without repainting the picture.
 *
 * Coordinates are in a 360 × 270 space; the scene box is always 4:3.
 */
const W = 360;
const H = 270;

function Backdrop({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

interface PieceProps {
  x: number;
  y: number;
  w: number;
  h: number;
  className?: string;
  delay?: number;
  duration?: number;
  children: ReactNode;
}

/** A small moving piece placed at (x, y) in scene coordinates. */
function Piece({ x, y, w, h, className, delay, duration, children }: PieceProps) {
  const style: CSSProperties = {
    position: "absolute",
    left: `${(x / W) * 100}%`,
    top: `${(y / H) * 100}%`,
    width: `${(w / W) * 100}%`,
    height: `${(h / H) * 100}%`,
    animationDelay: delay !== undefined ? `${delay}s` : undefined,
    animationDuration: duration !== undefined ? `${duration}s` : undefined,
  };
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={style} className={className} shapeRendering="crispEdges" aria-hidden="true">
      {children}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Arcade city at night
// ---------------------------------------------------------------------------

const BUILDINGS: [number, number, number][] = [
  [0, 36, 128], [36, 28, 108], [64, 40, 140], [104, 24, 96], [128, 44, 124],
  [172, 32, 144], [204, 28, 104], [232, 48, 132], [280, 32, 116], [312, 48, 136],
];

/** Lit windows on a 4px grid, picked by a fixed pattern so the skyline never changes between visits. */
const WINDOWS: [number, number, string][] = BUILDINGS.flatMap(([x, w, top], b) => {
  const out: [number, number, string][] = [];
  for (let wy = top + 8; wy < 168; wy += 12) {
    for (let wx = x + 6; wx < x + w - 6; wx += 10) {
      const k = (wx * 7 + wy * 13 + b * 5) % 9;
      if (k < 3) out.push([wx, wy, k === 0 ? "#4de8ff" : "#ffd447"]);
    }
  }
  return out;
});

const PIXEL_STARS: [number, number, string][][] = [
  [[20, 16, "#fff"], [112, 36, "#4de8ff"], [196, 20, "#fff"], [236, 60, "#ff6fae"], [340, 84, "#fff"], [68, 64, "#fff"]],
  [[48, 40, "#ff6fae"], [152, 12, "#fff"], [176, 72, "#fff"], [224, 36, "#4de8ff"], [332, 12, "#fff"], [8, 84, "#4de8ff"]],
];

const FLOOR_ROWS: [number, number, number][] = [
  [180, 16, 36],
  [196, 20, 45],
  [216, 24, 60],
  [240, 30, 72],
];

export function ArcadeScene() {
  return (
    <>
      <Backdrop>
        <rect width={W} height={H} fill="#0b1024" />
        <rect y="88" width={W} height="44" fill="#121a3d" />
        <rect y="132" width={W} height="48" fill="#1a2456" />
        {/* moon */}
        <g fill="#ffe9a8">
          <rect x="276" y="24" width="24" height="4" />
          <rect x="268" y="28" width="40" height="4" />
          <rect x="264" y="32" width="48" height="32" />
          <rect x="268" y="64" width="40" height="4" />
          <rect x="276" y="68" width="24" height="4" />
        </g>
        <g fill="#e6c97a">
          <rect x="276" y="40" width="8" height="8" />
          <rect x="296" y="52" width="4" height="4" />
          <rect x="288" y="32" width="4" height="4" />
        </g>
        {/* skyline */}
        {BUILDINGS.map(([x, w, top], i) => (
          <rect key={x} x={x} y={top} width={w} height={180 - top} fill={i % 2 ? "#1c2757" : "#18214a"} />
        ))}
        <rect x="114" y="80" width="4" height="16" fill="#18214a" />
        {WINDOWS.map(([x, y, c]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="4" height="4" fill={c} opacity="0.85" />
        ))}
        {/* deck */}
        {FLOOR_ROWS.map(([y, h, tw], r) =>
          Array.from({ length: Math.ceil(W / tw) + 1 }, (_, i) => (
            <rect key={`${r}-${i}`} x={i * tw - (r % 2 ? tw / 2 : 0)} y={y} width={tw} height={h} fill={(i + r) % 2 ? "#232e66" : "#1b2452"} />
          ))
        )}
        <rect y="176" width={W} height="4" fill="#4de8ff" />
        {/* arcade cabinet */}
        <rect x="28" y="132" width="32" height="48" fill="#ff6fae" />
        <rect x="28" y="128" width="32" height="6" fill="#ffd447" />
        <rect x="32" y="138" width="24" height="16" fill="#0b1024" />
        <rect x="26" y="158" width="36" height="6" fill="#c94f88" />
        <rect x="34" y="159" width="4" height="4" fill="#ffd447" />
        <rect x="46" y="159" width="4" height="4" fill="#4de8ff" />
        <rect x="52" y="159" width="4" height="4" fill="#5dffa0" />
        {/* crystal pedestal */}
        <rect x="164" y="170" width="32" height="8" fill="#3d4d94" />
        <rect x="168" y="166" width="24" height="4" fill="#5466b8" />
        {/* sign */}
        <rect x="268" y="124" width="64" height="24" fill="#0b1024" stroke="#ff6fae" strokeWidth="2" />
        <rect x="298" y="148" width="4" height="30" fill="#3d4d94" />
        <text x="300" y="142" textAnchor="middle" fontSize="15" fill="#ffd447" style={{ fontFamily: "var(--lu-font-display)", fontWeight: 700 }}>
          LV UP
        </text>
      </Backdrop>

      {PIXEL_STARS.map((group, i) => (
        <Piece key={i} x={0} y={0} w={W} h={92} className="sc-blink" delay={-i * 1.200}>
          {group.map(([x, y, c]) => (
            <rect key={`${x}-${y}`} x={x} y={y} width="4" height="4" fill={c} />
          ))}
        </Piece>
      ))}
      <Piece x={114} y={76} w={4} h={4} className="sc-blink" duration={1.200}>
        <rect width="4" height="4" fill="#ff5a6a" />
      </Piece>
      <Piece x={36} y={142} w={16} h={8} className="sc-blink" duration={1.800}>
        <rect width="16" height="8" fill="#4de8ff" />
      </Piece>
      <Piece x={166} y={132} w={28} h={32} className="sc-float-step">
        <g fill="#4de8ff">
          <rect x="10" y="0" width="8" height="4" />
          <rect x="6" y="4" width="16" height="4" />
          <rect x="2" y="8" width="24" height="12" />
          <rect x="6" y="20" width="16" height="4" />
          <rect x="10" y="24" width="8" height="4" />
        </g>
        <g fill="#c4f8ff">
          <rect x="10" y="4" width="4" height="4" />
          <rect x="6" y="8" width="4" height="8" />
        </g>
      </Piece>
    </>
  );
}
