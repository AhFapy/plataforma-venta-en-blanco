"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lock } from "lucide-react";

export function ChannelTabs({ channels }: { channels: { slug: string; name: string; emoji: string | null; unread?: number; locked?: boolean }[] }) {
  const path = usePathname();
  const current = path.split("/")[2] ?? channels[0]?.slug;
  return (
    <div className="-mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto">
      <div className="flex gap-2 w-max">
        {channels.map((c) => (
          <Link
            key={c.slug}
            href={`/comunidad/${c.slug}`}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm whitespace-nowrap transition-colors ${current === c.slug ? "bg-ink text-bg" : "bg-bg-badge text-ink-muted hover:text-ink"}`}
          >
            {c.locked ? <Lock size={13} aria-label="Cerrado" /> : c.emoji} {c.name}
            {current !== c.slug && (c.unread ?? 0) > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-brand text-white text-[11px] font-semibold grid place-items-center leading-none" title={`${c.unread} nuevas`}>{(c.unread ?? 0) > 99 ? "99+" : c.unread}</span>
            )}
          </Link>
        ))}
        <Link href="/testimonios" className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm whitespace-nowrap bg-bg-badge text-ink-muted hover:text-ink">💬 Testimonios</Link>
      </div>
    </div>
  );
}
