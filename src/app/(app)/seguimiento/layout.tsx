import Link from "next/link";
import { requireCsm } from "@/lib/auth";

export default async function FollowupLayout({ children }: { children: React.ReactNode }) {
  const { supabase } = await requireCsm();
  const [{ count: testis }, { count: refs }, { count: onbs }, { count: wins }] = await Promise.all([
    supabase.from("testimonials").select("id", { count: "exact", head: true }).eq("status", "enviado"),
    supabase.from("referral_sellers").select("user_id", { count: "exact", head: true }).eq("status", "pendiente"),
    supabase.from("onboardings").select("id", { count: "exact", head: true }).is("user_id", null),
    supabase.from("win_stories").select("post_id", { count: "exact", head: true }).eq("status", "pendiente"),
  ]);
  const count = (testis ?? 0) + (wins ?? 0);
  return (
    <div className="fade-in">
      <div className="flex flex-wrap gap-2 mb-8">
        <Link href="/seguimiento" className="rounded-full px-4 py-2 text-sm bg-bg-badge text-ink-muted hover:text-ink">Alumnos</Link>
        <Link href="/seguimiento/onboardings" className="rounded-full px-4 py-2 text-sm bg-bg-badge text-ink-muted hover:text-ink inline-flex items-center gap-1.5">
          Onboardings
          {(onbs ?? 0) > 0 && <span className="rounded-full bg-brand text-white text-[11px] leading-none px-1.5 py-1 tabular-nums">{onbs}</span>}
        </Link>
        <Link href="/seguimiento/reunion" className="rounded-full px-4 py-2 text-sm bg-bg-badge text-ink-muted hover:text-ink">Reunión</Link>
        <Link href="/seguimiento/hoja" className="rounded-full px-4 py-2 text-sm bg-bg-badge text-ink-muted hover:text-ink">Hoja</Link>
        <Link href="/seguimiento/retos" className="rounded-full px-4 py-2 text-sm bg-bg-badge text-ink-muted hover:text-ink">Retos</Link>
        <Link href="/seguimiento/resumen" className="rounded-full px-4 py-2 text-sm bg-bg-badge text-ink-muted hover:text-ink">Resumen</Link>
        <Link href="/seguimiento/eventos" className="rounded-full px-4 py-2 text-sm bg-bg-badge text-ink-muted hover:text-ink">Eventos presenciales</Link>
        <Link href="/seguimiento/zonas" className="rounded-full px-4 py-2 text-sm bg-bg-badge text-ink-muted hover:text-ink">Zonas</Link>
        <Link href="/seguimiento/referidos" className="rounded-full px-4 py-2 text-sm bg-bg-badge text-ink-muted hover:text-ink inline-flex items-center gap-1.5">
          Referidos
          {(refs ?? 0) > 0 && <span className="rounded-full bg-brand text-white text-[11px] leading-none px-1.5 py-1 tabular-nums">{refs}</span>}
        </Link>
        <Link href="/seguimiento/examen" className="rounded-full px-4 py-2 text-sm bg-bg-badge text-ink-muted hover:text-ink">Examen</Link>
        <Link href="/seguimiento/testimonios" className="rounded-full px-4 py-2 text-sm bg-bg-badge text-ink-muted hover:text-ink inline-flex items-center gap-1.5">
          Testimonios
          {count > 0 && <span className="rounded-full bg-brand text-white text-[11px] leading-none px-1.5 py-1 tabular-nums">{count}</span>}
        </Link>
      </div>
      {children}
    </div>
  );
}
