"use client";
import Link from "next/link";
import { useUnifiedWallet } from "@/hooks/useUnifiedWallet";
import { useGems } from "@/hooks/useGems";
import { Icon } from "@/components/ui/Icon";

/** Gem balance chip linking to the shop. */
export function GemChip() {
  const { publicKey } = useUnifiedWallet();
  const { balance } = useGems(publicKey?.toBase58() ?? null);
  if (balance === null) return null;
  return (
    <Link href="/shop" className="lu-chip shrink-0" aria-label={`${balance} gems, open the shop`}>
      <Icon name="gem" size={18} className="text-lu-gem" />
      {balance}
    </Link>
  );
}
