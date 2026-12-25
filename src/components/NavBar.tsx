"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useGame } from "@/components/GameProvider";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useLook } from "@/lib/look";

interface NavItem {
  href: string;
  label: string;
  icon: string;
  /** Drawn icon used by the new look. */
  svg: IconName;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: "⌂", svg: "home" },
  { href: "/agents", label: "Agents", icon: "▦", svg: "agents" },
  { href: "/battle", label: "Battle", icon: "⚔", svg: "battle" },
  { href: "/life", label: "Life", icon: "☀", svg: "life" },
  { href: "/rank", label: "Rank", icon: "🏆", svg: "rank" },
  { href: "/summon", label: "Summon", icon: "+", svg: "summon" },
  { href: "/raid", label: "Raid", icon: "🐉", svg: "raid" },
];

export function NavBar() {
  const { player } = useGame();
  const pathname = usePathname();
  const look = useLook();

  if (!player) return null;

  if (look) {
    return (
      <nav
        aria-label="Main"
        className="fixed bottom-0 left-0 right-0 z-50 border-lu-line pb-[env(safe-area-inset-bottom)]"
        style={{ background: "var(--lu-nav-bg)", borderTopWidth: "var(--lu-border-w)", borderTopStyle: "solid", fontFamily: "var(--lu-font-body)" }}
      >
        <div className="max-w-2xl mx-auto flex px-1">
          {NAV_ITEMS.map((item) => {
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex-1 min-w-0 h-[60px] flex flex-col items-center justify-center gap-1 active:scale-90 transition-transform ${
                  active ? "text-lu-ink" : "text-lu-dim"
                }`}
                style={{ touchAction: "manipulation", WebkitTapHighlightColor: "transparent" }}
              >
                <span
                  className={`grid place-items-center w-11 h-7 ${active ? "bg-lu-accent text-lu-accent-ink" : ""}`}
                  style={{ borderRadius: "var(--lu-radius-btn)" }}
                >
                  <Icon name={item.svg} size={20} />
                </span>
                <span className="text-[11px] font-bold leading-none truncate max-w-full">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    );
  }

  return (
    <>
      {/* Bottom Nav */}
      <nav className="fixed bottom-0 left-0 right-0 bg-gray-900 border-t border-gray-800 z-50 pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-2xl mx-auto flex">
          {NAV_ITEMS.map((item) => {
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex-1 flex flex-col items-center py-3 font-mono text-[10px] transition-colors min-w-0 ${
                  active ? "text-purple-400" : "text-gray-500 hover:text-gray-300"
                }`}
              >
                <span className="text-lg mb-0.5">{item.icon}</span>
                <span className="truncate w-full text-center">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
