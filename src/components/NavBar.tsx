"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useGame } from "@/components/GameProvider";
import { Icon, type IconName } from "@/components/ui/Icon";

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: "home" },
  { href: "/agents", label: "Agents", icon: "agents" },
  { href: "/battle", label: "Battle", icon: "battle" },
  { href: "/life", label: "Life", icon: "life" },
  { href: "/rank", label: "Rank", icon: "rank" },
  { href: "/summon", label: "Summon", icon: "summon" },
  { href: "/raid", label: "Raid", icon: "raid" },
];

export function NavBar() {
  const { player } = useGame();
  const pathname = usePathname();

  if (!player) return null;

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
                  <Icon name={item.icon} size={20} />
                </span>
                <span className="text-[11px] font-bold leading-none truncate max-w-full">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
  );
}
