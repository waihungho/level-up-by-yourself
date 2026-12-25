import type { CSSProperties, ReactNode } from "react";

/**
 * Backdrops for the agents' home on the dashboard, all drawn here (no image files).
 * Each is one static SVG (painted once) plus a few small moving pieces. The moving pieces
 * are separate elements animated with transform/opacity only, so the phone's compositor
 * moves them without repainting the picture.
 *
 * Coordinates are in a 360 × 270 space; the scene box is always 4:3.
 */
const W = 360;
const H = 270;

function Backdrop({ children, crisp = false }: { children: ReactNode; crisp?: boolean }) {
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full"
      shapeRendering={crisp ? "crispEdges" : undefined}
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
  crisp?: boolean;
  /** Size of the drawing inside, when it differs from the placed size (the drawing is scaled to fit). */
  vw?: number;
  vh?: number;
  children: ReactNode;
}

/** A small moving piece placed at (x, y) in scene coordinates. */
function Piece({ x, y, w, h, className, delay, duration, crisp, vw = w, vh = h, children }: PieceProps) {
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
    <svg viewBox={`0 0 ${vw} ${vh}`} style={style} className={className} shapeRendering={crisp ? "crispEdges" : undefined} aria-hidden="true">
      {children}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// A · Lantern Camp
// ---------------------------------------------------------------------------

const CAMP_STARS: [number, number, number][][] = [
  [[24, 22, 1.6], [96, 40, 1.2], [150, 16, 1.8], [214, 58, 1.2], [338, 24, 1.4], [62, 74, 1.1]],
  [[44, 50, 1.2], [122, 66, 1.4], [188, 30, 1.2], [246, 20, 1.6], [326, 76, 1.2], [8, 88, 1.2]],
  [[78, 14, 1.3], [168, 70, 1.1], [228, 86, 1.3], [270, 96, 1.1], [348, 54, 1.5], [110, 96, 1.1]],
];

const LANTERNS: [number, number, string][] = [
  [66.6, 105.1, "#ffd27a"],
  [115.2, 110.8, "#ff9d8a"],
  [180, 113, "#9fe8c7"],
  [244.8, 109.2, "#ffd27a"],
  [293.4, 102.3, "#ff9d8a"],
];

export function CampScene() {
  return (
    <>
      <Backdrop>
        <defs>
          <linearGradient id="camp-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1c1445" />
            <stop offset="0.6" stopColor="#4a2f78" />
            <stop offset="1" stopColor="#b85f85" />
          </linearGradient>
          <radialGradient id="camp-warm">
            <stop offset="0" stopColor="#ffb547" stopOpacity="0.5" />
            <stop offset="1" stopColor="#ffb547" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width={W} height="180" fill="url(#camp-sky)" />
        {/* moon */}
        <circle cx="292" cy="46" r="34" fill="#fff1c9" opacity="0.1" />
        <circle cx="292" cy="46" r="22" fill="#fff1c9" />
        <circle cx="284" cy="40" r="5" fill="#f1dcae" />
        <circle cx="299" cy="54" r="3.500" fill="#f1dcae" />
        {/* hills */}
        <path d="M0 150C40 120 80 118 120 138 160 110 215 104 260 132 300 112 335 116 360 130V190H0z" fill="#3b2b70" />
        {[[38, 132], [58, 126], [196, 112], [222, 116], [318, 120]].map(([x, y]) => (
          <path key={x} d={`M${x} ${y}l9 22h-18z`} fill="#2e2260" />
        ))}
        <path d="M0 168C70 138 150 140 200 152 250 140 320 142 360 158V200H0z" fill="#2c2259" />
        {/* meadow */}
        <path d="M0 178C90 152 270 152 360 178V270H0z" fill="#2f6650" />
        <path d="M0 178C90 152 270 152 360 178V186C270 160 90 160 0 186z" fill="#458a68" />
        {[[30, 232], [92, 250], [150, 236], [236, 246], [300, 228], [334, 254], [64, 204], [280, 200]].map(([x, y]) => (
          <path key={`${x}-${y}`} d={`M${x} ${y}l2-6 2 6m1 0 2-4 1 4`} stroke="#4f9a74" strokeWidth="1.500" fill="none" strokeLinecap="round" />
        ))}
        {/* tents */}
        <path d="M24 192 60 140l36 52z" fill="#ff9d5c" />
        <path d="M60 140 50 192h20z" fill="#7a3b1f" />
        <path d="M60 140v-10" stroke="#7a3b1f" strokeWidth="2" />
        <path d="M60 130h10l-3 3.500 3 3.500H60z" fill="#ffd27a" />
        <path d="M266 194 300 146l34 48z" fill="#8f7bff" />
        <path d="M300 146 291 194h18z" fill="#3c2f8a" />
        {/* lantern string */}
        <rect x="16" y="94" width="4" height="96" rx="2" fill="#1a1238" />
        <rect x="340" y="90" width="4" height="100" rx="2" fill="#1a1238" />
        <path d="M18 96Q180 132 342 92" stroke="#1a1238" strokeWidth="1.500" fill="none" />
        {/* campfire base */}
        <ellipse cx="180" cy="196" rx="92" ry="30" fill="url(#camp-warm)" />
        <rect x="164" y="191" width="32" height="6" rx="3" fill="#6b3f22" transform="rotate(14 180 194)" />
        <rect x="164" y="191" width="32" height="6" rx="3" fill="#84502b" transform="rotate(-14 180 194)" />
        {[[160, 198], [171, 201], [189, 201], [200, 198]].map(([x, y]) => (
          <ellipse key={x} cx={x} cy={y} rx="5" ry="3.500" fill="#5b4f86" />
        ))}
      </Backdrop>

      {CAMP_STARS.map((group, i) => (
        <Piece key={i} x={0} y={0} w={W} h={110} className="sc-twinkle" delay={-i}>
          {group.map(([x, y, r]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#fff6dc" />
          ))}
        </Piece>
      ))}
      {LANTERNS.map(([x, y, color], i) => (
        <Piece key={x} x={x - 6} y={y} w={12} h={16} className="sc-glow" delay={-i * 0.45}>
          <path d="M6 0v3" stroke="#1a1238" strokeWidth="1.500" />
          <rect x="1.500" y="3" width="9" height="11" rx="4" fill={color} />
          <rect x="3.500" y="5" width="2" height="5" rx="1" fill="#fff" opacity="0.6" />
        </Piece>
      ))}
      <Piece x={166} y={160} w={28} h={36} className="sc-flicker">
        <path d="M14 0c10 12 14 20 9 28-4 6-14 6-18 0C0 20 5 12 14 0z" fill="#ff7b3d" />
        <path d="M14 11c6 8 8 13 5 18-3 4-7 4-10 0-3-5-1-10 5-18z" fill="#ffc247" />
        <ellipse cx="14" cy="28" rx="4" ry="5" fill="#fff3b0" />
      </Piece>
      {[[120, 168, 0], [226, 176, -2.500], [84, 214, -4], [286, 218, -5.500]].map(([x, y, d]) => (
        <Piece key={x} x={x} y={y} w={6} h={6} className="sc-firefly" delay={d}>
          <circle cx="3" cy="3" r="2" fill="#fff3a0" />
        </Piece>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// B · Sunny Meadow
// ---------------------------------------------------------------------------

function Cloud({ fill = "#fff" }: { fill?: string }) {
  return (
    <>
      <ellipse cx="22" cy="20" rx="20" ry="10" fill={fill} />
      <ellipse cx="42" cy="15" rx="18" ry="13" fill={fill} />
      <ellipse cx="58" cy="21" rx="14" ry="9" fill={fill} />
    </>
  );
}

const FLOWERS: [number, number, string][] = [
  [22, 216, "#ff8fb8"], [44, 246, "#fff"], [78, 226, "#ffd23f"], [120, 256, "#ff8fb8"], [262, 252, "#fff"],
  [292, 222, "#ffd23f"], [322, 244, "#ff8fb8"], [344, 212, "#fff"], [104, 200, "#fff"], [248, 204, "#ff8fb8"],
];

export function MeadowScene() {
  return (
    <>
      <Backdrop>
        <defs>
          <linearGradient id="meadow-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#6fc8ff" />
            <stop offset="1" stopColor="#e3f6ff" />
          </linearGradient>
        </defs>
        <rect width={W} height="190" fill="url(#meadow-sky)" />
        <circle cx="58" cy="50" r="20" fill="#ffd23f" />
        <circle cx="58" cy="50" r="20" fill="none" stroke="#ffb300" strokeWidth="2" />
        <path d="M0 150C50 112 110 112 160 140 210 108 290 104 360 138V190H0z" fill="#b9eeb0" />
        <path d="M0 166C80 134 150 140 210 156 260 138 320 140 360 150V200H0z" fill="#8fdc8d" />
        <path d="M0 178C90 154 270 154 360 178V270H0z" fill="#6ccb74" />
        <path d="M0 178C90 154 270 154 360 178V186C270 162 90 162 0 186z" fill="#86d98a" />
        {/* path */}
        <path d="M150 270C150 236 214 226 204 200 198 186 182 178 184 161h12c-2 13 20 22 26 40 9 28-32 40-26 69z" fill="#f4dfae" />
        {/* tree */}
        <rect x="47" y="150" width="10" height="38" rx="3" fill="#9b6a43" />
        <circle cx="36" cy="140" r="17" fill="#46b35f" />
        <circle cx="68" cy="140" r="17" fill="#46b35f" />
        <circle cx="52" cy="124" r="24" fill="#4fbf68" />
        <circle cx="45" cy="116" r="7" fill="#6fd684" />
        <circle cx="64" cy="134" r="5" fill="#6fd684" />
        {/* training dummy */}
        <rect x="262" y="156" width="5" height="36" rx="2" fill="#9b6a43" />
        <rect x="248" y="164" width="33" height="5" rx="2.500" fill="#b07c50" />
        <circle cx="264.500" cy="152" r="9" fill="#f6d68a" stroke="#c79a3e" strokeWidth="2" />
        <path d="M261 151h1.500M267 151h1.500M262 155.500h5" stroke="#8a6420" strokeWidth="1.500" strokeLinecap="round" />
        {/* flag pole */}
        <rect x="318" y="112" width="4" height="78" rx="2" fill="#8a6a4a" />
        <circle cx="320" cy="111" r="3.500" fill="#ffd23f" />
        {FLOWERS.map(([x, y, c]) => (
          <g key={`${x}-${y}`}>
            <circle cx={x} cy={y} r="3" fill={c} />
            <circle cx={x} cy={y} r="1.200" fill="#f79a1e" />
          </g>
        ))}
      </Backdrop>

      <Piece x={24} y={16} w={68} h={68} className="sc-spin">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <rect key={a} x="32" y="2" width="4" height="9" rx="2" fill="#ffc21a" transform={`rotate(${a} 34 34)`} />
        ))}
      </Piece>
      <Piece x={-80} y={26} w={72} h={34} className="sc-drift" delay={-22}>
        <Cloud />
      </Piece>
      <Piece x={-80} y={70} w={54} h={26} vw={72} vh={34} className="sc-drift" delay={-48} duration={80}>
        <Cloud fill="#f4fbff" />
      </Piece>
      <Piece x={-80} y={6} w={44} h={21} vw={72} vh={34} className="sc-drift" delay={-5} duration={95}>
        <Cloud fill="#f4fbff" />
      </Piece>
      <Piece x={322} y={114} w={30} h={22} className="sc-wave">
        <path d="M0 1h29l-7 10 7 10H0z" fill="#7c5cff" />
        <path d="M6 11l2.200-4.500 2.200 4.500 4.600.700-3.400 3.200.800 4.600-4.200-2.200-4.200 2.200.800-4.600L1.400 11.700z" fill="#ffd23f" transform="translate(2 -1) scale(0.8)" />
      </Piece>
      {[[132, 172, 0, "#ff8fb8"], [228, 184, -3, "#ffb13d"]].map(([x, y, d, c]) => (
        <Piece key={x as number} x={x as number} y={y as number} w={10} h={8} className="sc-firefly" delay={d as number}>
          <path d="M5 4 1 1v5zM5 4l4-3v5z" fill={c as string} />
        </Piece>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// C · Pixel Arcade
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
      <Backdrop crisp>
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
        <rect x="268" y="142" width="64" height="24" fill="#0b1024" stroke="#ff6fae" strokeWidth="2" />
        <rect x="298" y="166" width="4" height="12" fill="#3d4d94" />
        <text x="300" y="160" textAnchor="middle" fontSize="15" fill="#ffd447" style={{ fontFamily: "var(--lu-font-display)", fontWeight: 700 }}>
          LV UP
        </text>
      </Backdrop>

      {PIXEL_STARS.map((group, i) => (
        <Piece key={i} x={0} y={0} w={W} h={92} className="sc-blink" delay={-i * 1.200} crisp>
          {group.map(([x, y, c]) => (
            <rect key={`${x}-${y}`} x={x} y={y} width="4" height="4" fill={c} />
          ))}
        </Piece>
      ))}
      <Piece x={114} y={76} w={4} h={4} className="sc-blink" duration={1.200} crisp>
        <rect width="4" height="4" fill="#ff5a6a" />
      </Piece>
      <Piece x={36} y={142} w={16} h={8} className="sc-blink" duration={1.800} crisp>
        <rect width="16" height="8" fill="#4de8ff" />
      </Piece>
      <Piece x={166} y={132} w={28} h={32} className="sc-float-step" crisp>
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
