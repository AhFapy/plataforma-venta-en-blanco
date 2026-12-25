import { requireMember } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { PUBLIC_URL, STATUS, PCT, commission, euros, type PayLink, type Referral } from "@/lib/referidos";
import { fmtDate } from "@/lib/utils";
import { FollowUp, PayLinks, ReferralForm, ShareLink } from "./Invite";

export const metadata = { title: "Referidos" };

export default async function Referidos() {
  const { supabase, profile } = await requireMember();
  const [{ data: codeRows }, { data }, { data: links }] = await Promise.all([
    supabase.rpc("my_referral_code"),
    supabase.from("referrals").select("*").eq("user_id", profile.id).order("created_at", { ascending: false }),
    // RLS: solo devuelve algo si tiene un referido aceptado y sin cerrar
    supabase.from("referral_pay_links").select("*").eq("active", true).order("position"),
  ]);
  const mine = (codeRows as { code: string; clicks: number }[] | null)?.[0];
  const list = (data ?? []) as Referral[];
  const earned = list.reduce((a, r) => a + commission(r), 0);
  const paid = list.reduce((a, r) => a + r.paid_cents, 0);

  return (
    <div className="fade-in max-w-4xl space-y-5">
      <PageHeader title="Trae a un amigo" emphasis="y comisiona." />

      <section className="rounded-[24px] bg-bg-dark on-dark text-[#f5f4ef] p-6 sm:p-8 grid md:grid-cols-2 gap-8">
        <div className="space-y-6">
          <div className="flex gap-5">
            <p className="text-[44px] leading-none font-semibold tracking-[-0.04em] text-accent w-[112px] shrink-0 whitespace-nowrap">10 %</p>
            <p className="text-[15px]"><span className="block font-semibold">Le mandas tu enlace</span><span className="text-[#a4a8a4]">Ve el vídeo, agenda su llamada y el equipo hace la venta.</span></p>
          </div>
          <div className="flex gap-5">
            <p className="text-[44px] leading-none font-semibold tracking-[-0.04em] text-accent w-[112px] shrink-0 whitespace-nowrap">20 %</p>
            <p className="text-[15px]"><span className="block font-semibold">Lo cierras tú</span><span className="text-[#a4a8a4]">Ona lo acepta y te salen aquí los enlaces de pago.</span></p>
          </div>
        </div>
        <div className="space-y-3">
          <p className="font-semibold">Tu enlace</p>
          {mine ? <ShareLink url={`${PUBLIC_URL}/r/${mine.code}`} /> : <p className="text-[#a4a8a4]">No hemos podido cargar tu enlace. Recarga la página.</p>}
          {mine && mine.clicks > 0 && <p className="text-sm text-[#a4a8a4]">Se ha abierto {mine.clicks} {mine.clicks === 1 ? "vez" : "veces"}</p>}
        </div>
      </section>

      <section className="feed-card p-6 sm:p-7 space-y-4">
        <div>
          <h2 className="text-[22px] font-semibold tracking-[-0.03em]">Apunta a tu amigo</h2>
          <p className="text-ink-muted">Así queda a tu nombre desde hoy, lo cierre quien lo cierre.</p>
        </div>
        <ReferralForm />
      </section>

      <section className="feed-card p-6 sm:p-7 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-[22px] font-semibold tracking-[-0.03em]">Tus referidos</h2>
          {earned > 0 && <p className="text-sm text-ink-muted">Ganado {euros(earned)} · Pendiente de pagarte <span className="font-semibold text-ink">{euros(Math.max(0, earned - paid))}</span></p>}
        </div>
        {list.length === 0 ? (
          <p className="text-ink-muted">Aún no has apuntado a nadie.</p>
        ) : (
          <ul className="divide-y divide-line">
            {list.map((r) => (
              <li key={r.id} className="py-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold">{r.name}</p>
                  <p className="text-sm text-ink-muted">{STATUS[r.status]} · {r.mode === "agenda" ? "Lo cierra el equipo" : "Lo cierras tú"}, {PCT[r.mode]} % · {fmtDate(r.created_at)}</p>
                </div>
                {r.collected_cents > 0 ? (
                  <p className="font-semibold text-brand tabular-nums">{euros(commission(r))}</p>
                ) : r.mode === "cierre" && (r.status === "registrado" || r.status === "agendado") ? (
                  r.approval === "pendiente" ? <p className="text-sm text-ink-muted">Esperando a Ona</p>
                  : r.approval === "rechazado" ? <p className="w-full text-sm text-ink-muted">No aceptado{r.decision_note ? `: ${r.decision_note}` : "."}</p>
                  : r.ready_at ? <p className="text-sm text-ink-muted">Estamos comprobando el pago</p>
                  : <><PayLinks name={r.name} links={(links ?? []) as PayLink[]} /><FollowUp id={r.id} ask={Date.now() - new Date(r.touched_at).getTime() > 3 * 86_400_000} /></>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-sm text-ink-faint">La comisión se calcula sobre lo que se cobra. Si tu amigo paga a plazos, la vas recibiendo según paga.</p>
    </div>
  );
}
