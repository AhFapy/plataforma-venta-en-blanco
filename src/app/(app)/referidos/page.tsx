import { requireMember } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { getReferralInfo } from "@/lib/referral-code";
import { STATUS, PCT, commission, euros, type Referral } from "@/lib/referidos";
import { fmtDate } from "@/lib/utils";
import { FollowUp, ReferralForm, SellerBox, ShareLink } from "./Invite";

export const metadata = { title: "Referidos" };

export default async function Referidos() {
  const { supabase, profile } = await requireMember();
  const [info, { data }] = await Promise.all([
    getReferralInfo(supabase, profile.id),
    supabase.from("referrals").select("*").eq("user_id", profile.id).order("created_at", { ascending: false }),
  ]);
  const admitted = info?.seller === "aceptado";
  const list = (data ?? []) as Referral[];
  const earned = list.reduce((a, r) => a + commission(r), 0);
  const paid = list.reduce((a, r) => a + r.paid_cents, 0);

  const hero = (
      <section className="rounded-[24px] bg-bg-dark on-dark text-[#f5f4ef] p-6 sm:p-8 grid md:grid-cols-2 gap-8">
        <div className="space-y-6">
          <div className="flex gap-5">
            <p className="text-[44px] leading-none font-semibold tracking-[-0.04em] text-accent w-[112px] shrink-0 whitespace-nowrap">10 %</p>
            <p className="text-[15px]"><span className="block font-semibold">Le mandas tu enlace</span><span className="text-[#a4a8a4]">Ve el vídeo, agenda su llamada y el equipo hace la venta.</span></p>
          </div>
          <div className="flex gap-5">
            <p className="text-[44px] leading-none font-semibold tracking-[-0.04em] text-accent w-[112px] shrink-0 whitespace-nowrap">20 %</p>
            <p className="text-[15px]"><span className="block font-semibold">Lo cierras tú</span><span className="text-[#a4a8a4]">Haces tú la venta. Antes te tiene que admitir Ona.</span></p>
          </div>
        </div>
        <div className="space-y-3">
          <p className="font-semibold">Tu enlace</p>
          {info ? <ShareLink url={info.url} /> : <p className="text-[#a4a8a4]">No hemos podido cargar tu enlace. Recarga la página.</p>}
          {info && info.clicks > 0 && <p className="text-sm text-[#a4a8a4]">Se ha abierto {info.clicks} {info.clicks === 1 ? "vez" : "veces"}</p>}
        </div>
      </section>
  );

  return (
    <div className="fade-in max-w-4xl space-y-5">
      {admitted ? <PageHeader title="Tu panel" emphasis="de referidos." /> : <PageHeader title="Trae a un amigo" emphasis="y comisiona." />}

      {!admitted && hero}

      {info && (
        <section className="feed-card p-6 sm:p-7 space-y-4">
          <h2 className="text-[22px] font-semibold tracking-[-0.03em]">{admitted ? "Enlaces de pago" : "Cerrar tú y llevarte el 20 %"}</h2>
          <SellerBox seller={info.seller} note={info.note} links={info.links} />
          {admitted && <p className="text-[15px]"><b>Los enlaces de pago son solo para tus leads, no los reenvíes.</b> No prometas nada que la formación no prometa.</p>}
        </section>
      )}

      {/* Solo para quien cierra él. Al 10 % basta con mandar el enlace. */}
      {admitted && (
        <section className="feed-card p-6 sm:p-7 space-y-4">
          <div>
            <h2 className="text-[22px] font-semibold tracking-[-0.03em]">Anota un lead</h2>
            <p className="text-ink-muted">Apunta a quien vayas a cerrar tú, para que quede a tu nombre desde hoy.</p>
          </div>
          <ReferralForm />
        </section>
      )}

      {(admitted || list.length > 0) && (
      <section className="feed-card p-6 sm:p-7 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-[22px] font-semibold tracking-[-0.03em]">{admitted ? "Tus leads" : "Tus referidos"}</h2>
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
                  r.ready_at ? <p className="text-sm text-ink-muted">Estamos comprobando el pago</p>
                  : <FollowUp id={r.id} ask={Date.now() - new Date(r.touched_at).getTime() > 3 * 86_400_000} />
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
      )}

      {admitted && hero}

      <p className="text-sm text-ink-faint">La comisión se calcula sobre lo que se cobra. Si tu amigo paga a plazos, la vas recibiendo según paga.</p>
    </div>
  );
}
