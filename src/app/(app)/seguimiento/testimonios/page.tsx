import { requireCsm } from "@/lib/auth";
import { Avatar } from "@/components/Avatar";
import { PageHeader } from "@/components/PageHeader";
import { fmtDateTime } from "@/lib/utils";
import { Moderate } from "./Moderate";
import Link from "next/link";
import { eur, type Overview } from "@/lib/followup";
import { TestimonialRequest } from "../TestimonialRequest";
import { Linkify } from "@/components/Linkify";
import { WinStory } from "./WinStory";

export const metadata = { title: "Testimonios · Seguimiento" };

type T = { id: string; body: string; kind: string; status: string; updated_at: string; published_at: string | null; author: { full_name: string | null; avatar_url: string | null } | null };

type W = { post_id: string; status: string; error: string | null; sent_at: string | null; post: { author: { full_name: string | null } | null } | null };

export default async function ModerateTestimonials() {
  const { supabase } = await requireCsm();
  const [{ data: ov }, { data: fu }] = await Promise.all([
    supabase.rpc("followup_overview"),
    supabase.from("followups").select("user_id,objective_met,testimonial,testimonial_requested_at,status"),
  ]);
  // Solo le salen a Javi, Ona y Ahmed: a los demás no les deja la base de datos
  const { data: ws } = await supabase.from("win_stories")
    .select("post_id,status,error,sent_at,post:posts(author:profiles!posts_author_id_fkey(full_name))")
    .in("status", ["pendiente", "publicando"]).order("created_at", { ascending: false });
  const wins = (ws ?? []) as unknown as W[];
  const { data } = await supabase.from("testimonials")
    .select("id,body,kind,status,updated_at,published_at,author:profiles!testimonials_user_id_fkey(full_name,avatar_url)")
    .in("status", ["enviado", "publicado"]).order("updated_at", { ascending: false });
  const rows = (data ?? []) as unknown as T[];
  const pending = rows.filter((r) => r.status === "enviado");
  // Vídeo: a quién le toca (objetivo cumplido) y a quién ya se le ha pasado a Javi
  const ovBy = new Map(((ov ?? []) as Overview[]).map((o) => [o.user_id, o]));
  const video = (fu ?? []).filter((f) => f.testimonial !== "hecho" && ovBy.has(f.user_id)).map((f) => ({ f, o: ovBy.get(f.user_id)! }));
  const toRecord = video.filter(({ f }) => f.testimonial_requested_at);
  const candidates = video.filter(({ f }) => !f.testimonial_requested_at && f.objective_met);
  const published = rows.filter((r) => r.status === "publicado");

  const Card = ({ t }: { t: T }) => (
    <article className="card p-5 space-y-3">
      <div className="flex items-center gap-3">
        <Avatar name={t.author?.full_name} url={t.author?.avatar_url} size={36} />
        <div className="flex-1 min-w-0">
          <p className="font-medium truncate">{t.author?.full_name ?? "—"}</p>
          <p className="text-xs text-ink-faint">{t.kind === "tangible" ? "Resultado tangible" : "Resultado no tangible"} · {fmtDateTime(t.published_at ?? t.updated_at)}</p>
        </div>
      </div>
      <p className="text-[15px] whitespace-pre-line break-words"><Linkify text={t.body} /></p>
      <Moderate id={t.id} status={t.status} />
    </article>
  );

  return (
    <div className="space-y-8 max-w-3xl">
      <PageHeader title="Testimonios por" emphasis="conseguir." />
      {([["Le toca grabar", candidates, "Nadie nuevo que haya cumplido su objetivo."], ["Pendiente de grabar con Javi", toRecord, "Nadie pendiente de grabar."]] as const).map(([title, items, empty]) => (
        <section key={title} className="space-y-3">
          <p className="label">{title}</p>
          {items.length === 0 && <p className="text-sm text-ink-muted">{empty}</p>}
          {items.map(({ f, o }) => (
            <article key={f.user_id} className="card p-5 space-y-3">
              <div className="flex items-center gap-3">
                <Avatar name={o.full_name} url={o.avatar_url} size={36} />
                <div className="flex-1 min-w-0">
                  <Link href={`/seguimiento/${f.user_id}`} className="font-medium truncate hover:underline">{o.full_name ?? "—"}</Link>
                  <p className="text-xs text-ink-faint">{f.objective_met ? "Objetivo cumplido" : `Mes ${o.month}`} · {eur(o.revenue)}</p>
                </div>
              </div>
              <TestimonialRequest userId={f.user_id} done={false} requestedAt={f.testimonial_requested_at} />
            </article>
          ))}
        </section>
      ))}
      {wins.length > 0 && (
        <section className="space-y-3">
          <p className="label">Wins para las historias de @ventaenblanco</p>
          {wins.map((w) => (
            <WinStory key={w.post_id + w.status} id={w.post_id} name={w.post?.author?.full_name ?? "Alumno"} sending={w.status === "publicando"}
              stuck={!!w.sent_at && Date.now() - new Date(w.sent_at).getTime() > 10 * 60_000} error={w.error} />
          ))}
        </section>
      )}
      <section className="space-y-3">
        <p className="label">Escritos, por revisar</p>
        {pending.length === 0 && <p className="text-sm text-ink-muted">No hay testimonios esperando revisión.</p>}
        {pending.map((t) => <Card key={t.id} t={t} />)}
      </section>
      {published.length > 0 && (
        <section className="space-y-3">
          <p className="label">Publicados</p>
          {published.map((t) => <Card key={t.id} t={t} />)}
        </section>
      )}
    </div>
  );
}
