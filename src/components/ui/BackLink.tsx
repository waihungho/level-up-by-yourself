import Link from "next/link";
import { Icon } from "@/components/ui/Icon";

/** "Back to …" as a full-size tap target. */
export function BackLink({ href, children, className = "" }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link href={href} className={`lu-chip ${className}`}>
      <Icon name="back" size={16} />
      {children}
    </Link>
  );
}
