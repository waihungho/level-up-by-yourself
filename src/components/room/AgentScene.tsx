"use client";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { PixelSprite } from "@/components/PixelSprite";
import { Icon } from "@/components/ui/Icon";
import { isShiny } from "@/lib/shiny";
import type { Look } from "@/lib/look";
import type { Agent } from "@/lib/types";
import { ArcadeScene, CampScene, MeadowScene } from "./scenes";

/** Scene coordinates (see scenes.tsx): agents stroll inside this band of ground. */
const VB_W = 360;
const WALK = { x0: 30, x1: 330, y0: 206, y1: 258 };
/** More than this and the ground gets crowded; the strip under the scene lists everyone. */
const MAX_SHOWN = 12;
const TICK_MS = 700;
const SPEED = 26; // scene units per second
const MIN_PAUSE_MS = 2500;
const MAX_PAUSE_MS = 7000;
const TRIES = 6;

interface Spot {
  x: number;
  y: number;
  /** Faces left. */
  flip: boolean;
  walking: boolean;
  /** Duration of the current stroll. */
  ms: number;
}

function homeSpot(index: number, count: number): Spot {
  const x = WALK.x0 + ((index + 0.5) / count) * (WALK.x1 - WALK.x0);
  const y = WALK.y0 + (index % 2 ? 0.8 : 0.15) * (WALK.y1 - WALK.y0);
  return { x, y, flip: index % 2 === 1, walking: false, ms: 0 };
}

interface WalkerProps {
  agent: Agent;
  spot: Spot;
  size: number;
  width: number;
  selected: boolean;
  hop: number;
  onSelect: (id: string) => void;
}

const Walker = memo(function Walker({ agent, spot, size, width, selected, hop, onSelect }: WalkerProps) {
  const scale = width / VB_W;
  const left = spot.x * scale - size / 2;
  // Feet sit on row 28 of the 32-row sprite.
  const top = spot.y * scale - size * 0.875;
  return (
    <button
      type="button"
      onClick={() => onSelect(agent.id)}
      aria-label={`${agent.name}, ${agent.roleTitle}`}
      aria-pressed={selected}
      className="absolute left-0 top-0 p-0 bg-transparent border-0 cursor-pointer"
      style={{
        width: size,
        height: size,
        zIndex: Math.round(spot.y),
        transform: `translate3d(${left}px, ${top}px, 0)`,
        transition: spot.ms ? `transform ${spot.ms}ms linear` : undefined,
        touchAction: "manipulation",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      <span
        className="absolute left-1/2 rounded-[50%] bg-black/25"
        style={{ width: size * 0.5, height: size * 0.12, bottom: size * 0.08, marginLeft: -size * 0.25 }}
      />
      {/* key restarts the hop animation on every tap */}
      <span key={hop} className={`block ${hop ? "lu-hop" : ""}`}>
        <span className={`block ${spot.walking ? "lu-walk" : ""}`}>
          <span className="block" style={{ transform: spot.flip ? "scaleX(-1)" : undefined }}>
            <PixelSprite spriteSeed={agent.spriteSeed as Record<string, number>} role={agent.role} size={size} shiny={isShiny(agent.id)} />
          </span>
        </span>
      </span>
      {selected && (
        <span className="absolute left-1/2 -ml-[7px] -top-1 text-lu-accent lu-pop" aria-hidden="true">
          <svg width="14" height="10" viewBox="0 0 14 10">
            <path d="M1 1h12L7 9z" fill="currentColor" stroke="rgba(0,0,0,.5)" strokeWidth="1" />
          </svg>
        </span>
      )}
    </button>
  );
});

interface AgentSceneProps {
  agents: Agent[];
  look: Look;
}

/**
 * The agents' home: they stroll around a drawn backdrop. Movement is a CSS transition per
 * stroll (no per-frame script); a slow timer only decides who walks where next. Stops
 * while off screen, in a background tab, or when the phone asks for reduced motion.
 */
export function AgentScene({ agents, look }: AgentSceneProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [moves, setMoves] = useState<Record<string, Spot>>({});
  // Same value as `moves`, readable from the timer without re-creating it.
  const movesRef = useRef(moves);
  const [selected, setSelected] = useState<{ id: string; hop: number } | null>(null);
  const [paused, setPaused] = useState(false);

  const shown = agents.length > MAX_SHOWN ? agents.slice(0, MAX_SHOWN) : agents;
  const shownRef = useRef(shown);
  useEffect(() => {
    shownRef.current = shown;
  });

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(box);
    const io = new IntersectionObserver(([entry]) => setPaused(!entry.isIntersecting));
    io.observe(box);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  useEffect(() => {
    if (paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const nextAt = new Map<string, number>();
    const walkUntil = new Map<string, number>();
    const timer = setInterval(() => {
      if (document.hidden) return;
      const now = performance.now();
      const list = shownRef.current;
      const prev = movesRef.current;
      let next: Record<string, Spot> | null = null;
      const spotOf = (id: string, i: number) => next?.[id] ?? prev[id] ?? homeSpot(i, list.length);
      list.forEach((agent, i) => {
        const cur = spotOf(agent.id, i);
        if (cur.walking) {
          if (now >= (walkUntil.get(agent.id) ?? 0)) (next ??= { ...prev })[agent.id] = { ...cur, walking: false };
          return;
        }
        const due = nextAt.get(agent.id);
        if (due === undefined) {
          // First sight: stagger the first strolls.
          nextAt.set(agent.id, now + 400 + Math.random() * 5000);
          return;
        }
        if (now < due) return;
        // Of a few random places, walk to the one with the most room around it.
        let best = { x: cur.x, y: cur.y, room: -1 };
        for (let t = 0; t < TRIES; t++) {
          const x = WALK.x0 + Math.random() * (WALK.x1 - WALK.x0);
          const y = WALK.y0 + Math.random() * (WALK.y1 - WALK.y0);
          let room = Infinity;
          list.forEach((other, j) => {
            if (other.id === agent.id) return;
            const o = spotOf(other.id, j);
            // Depth is squeezed on screen, so distance in y counts more.
            room = Math.min(room, Math.hypot(x - o.x, (y - o.y) * 2.5));
          });
          if (room > best.room) best = { x, y, room };
        }
        const ms = Math.max(600, (Math.hypot(best.x - cur.x, best.y - cur.y) / SPEED) * 1000);
        walkUntil.set(agent.id, now + ms);
        nextAt.set(agent.id, now + ms + MIN_PAUSE_MS + Math.random() * (MAX_PAUSE_MS - MIN_PAUSE_MS));
        (next ??= { ...prev })[agent.id] = { x: best.x, y: best.y, flip: best.x < cur.x, walking: true, ms };
      });
      if (next) {
        movesRef.current = next;
        setMoves(next);
      }
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [paused]);

  // The name tag closes by itself.
  const selectedKey = selected ? `${selected.id}:${selected.hop}` : null;
  useEffect(() => {
    if (!selectedKey) return;
    const t = setTimeout(() => setSelected(null), 5000);
    return () => clearTimeout(t);
  }, [selectedKey]);

  const select = useCallback((id: string) => setSelected((s) => ({ id, hop: (s?.hop ?? 0) + 1 })), []);
  const size = width >= 480 ? 96 : 64;
  const picked = selected ? shown.find((a) => a.id === selected.id) : undefined;

  return (
    <div
      ref={boxRef}
      data-perf-ready
      className={`lu-scene relative w-full overflow-hidden select-none ${paused ? "is-paused" : ""}`}
      style={{ aspectRatio: "4 / 3", borderRadius: "calc(var(--lu-radius) - 6px)", contain: "layout paint" }}
    >
      {look === "a" && <CampScene />}
      {look === "b" && <MeadowScene />}
      {look === "c" && <ArcadeScene />}

      {width > 0 &&
        shown.map((agent, i) => (
          <Walker
            key={agent.id}
            agent={agent}
            spot={moves[agent.id] ?? homeSpot(i, shown.length)}
            size={size}
            width={width}
            selected={selected?.id === agent.id}
            hop={selected?.id === agent.id ? selected.hop : 0}
            onSelect={select}
          />
        ))}

      {shown.length === 0 && (
        <div className="absolute inset-x-0 bottom-[14%] flex justify-center">
          <Link href="/summon" className="lu-btn lu-btn-primary">
            <Icon name="summon" size={20} />
            Summon your first agent
          </Link>
        </div>
      )}

      {picked && (
        <Link
          href={`/agents/${picked.id}`}
          className="lu-chip lu-pop absolute left-2 top-2 max-w-[calc(100%-16px)]"
          style={{ zIndex: 400 }}
        >
          <span className="truncate">
            {picked.name} <span className="text-lu-dim font-normal">· {picked.roleTitle}</span>
          </span>
          <Icon name="chevron" size={16} className="shrink-0" />
        </Link>
      )}
    </div>
  );
}
