import type { ReactNode } from "react";

/**
 * The game's own icon set, drawn here on a 24px grid (no emoji, no icon font), so icons
 * look the same on every phone and take the colour of the text around them.
 */
export type IconName =
  | "home"
  | "agents"
  | "battle"
  | "life"
  | "rank"
  | "summon"
  | "raid"
  | "gem"
  | "shop"
  | "pass"
  | "compass"
  | "story"
  | "guide"
  | "check"
  | "heart"
  | "star"
  | "chevron"
  | "back"
  | "close";

const PATHS: Record<IconName, ReactNode> = {
  home: (
    <>
      <path d="M4 11.5 12 4l8 7.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" />
      <path d="M10 20v-5h4v5" />
    </>
  ),
  agents: (
    <>
      <circle cx="9" cy="8.5" r="3" />
      <path d="M3.5 19.5c0-3 2.4-5.2 5.5-5.2s5.5 2.2 5.5 5.2" />
      <circle cx="17" cy="9.5" r="2.3" />
      <path d="M17 14.6c2.2 0 3.8 1.7 3.8 4.2" />
    </>
  ),
  battle: (
    <>
      <path d="M5 4l9.5 9.5M12.5 16.5l4-4M15.5 15.5 19 19" />
      <path d="M19 4 9.5 13.5M7.5 12.5l4 4M8.500 15.5 5 19" />
    </>
  ),
  life: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300 7 7M17 17l1.700 1.700M18.700 5.300 17 7M7 17l-1.700 1.700" />
    </>
  ),
  rank: (
    <>
      <path d="M7 4h10v5a5 5 0 0 1-10 0z" />
      <path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v3M8 20h8M9.500 17h5" />
    </>
  ),
  summon: (
    <>
      <path d="M11 4l1.600 5.400L18 11l-5.400 1.600L11 18l-1.600-5.400L4 11l5.400-1.600z" fill="currentColor" />
      <path d="M18.500 3v4M16.500 5h4M18.500 16.500v3M17 18h3" />
    </>
  ),
  raid: (
    <>
      <path d="M6 9 4 4l5 3h6l5-3-2 5v5a6 6 0 0 1-12 0z" />
      <path d="M9 12.200l1.800 1M15 12.200l-1.800 1M10 17h4" />
    </>
  ),
  gem: (
    <>
      <path d="M6.500 4h11L22 9.500 12 21 2 9.500z" />
      <path d="M2 9.500h20M9.500 4 8 9.500 12 21l4-11.500L14.500 4" />
    </>
  ),
  shop: (
    <>
      <path d="M5 8h14l-1 12H6z" />
      <path d="M9 8V7a3 3 0 0 1 6 0v1" />
    </>
  ),
  pass: (
    <>
      <path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z" />
      <path d="M14.500 7v2M14.500 11v2M14.500 15v2" />
    </>
  ),
  compass: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M15.800 8.200 13.600 13.600 8.200 15.800 10.400 10.400z" fill="currentColor" />
    </>
  ),
  story: (
    <>
      <path d="M12 6.500C10 5 6 4.800 3 5.800V19c3-1 7-.800 9 .700 2-1.500 6-1.700 9-.700V5.800c-3-1-7-.800-9 .700z" />
      <path d="M12 6.500v13" />
    </>
  ),
  guide: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.600 9.600a2.500 2.500 0 1 1 3.700 2.200c-.800.500-1.300 1-1.300 2" />
      <circle cx="12" cy="16.800" r=".600" fill="currentColor" />
    </>
  ),
  check: <path d="M5 12.500l5 5 9-10.500" />,
  heart: <path d="M12 20C5 15 3 11.500 3 8.500a4.500 4.500 0 0 1 9-1.500 4.500 4.500 0 0 1 9 1.500c0 3-2 6.500-9 11.500z" />,
  star: <path d="M12 3l2.700 5.700 6.300.800-4.600 4.400 1.200 6.300L12 17.200l-5.600 3 1.200-6.300L3 9.500l6.300-.800z" />,
  chevron: <path d="M9 6l6 6-6 6" />,
  back: <path d="M15 6l-6 6 6 6" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
};

interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
  /** Fill the outline too (for small, solid badges). */
  solid?: boolean;
}

export function Icon({ name, size = 24, className, solid = false }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={solid ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}
