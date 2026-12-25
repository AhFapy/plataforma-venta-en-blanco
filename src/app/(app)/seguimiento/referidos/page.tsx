import Link from "next/link";
import { requireCsm } from "@/lib/auth";
import { STATUS, type Referral, type SellerStatus } from "@/lib/referidos";
import { timeAgo } from "@/lib/utils";
import { Change, Decide } from "./Decide";

export const metadata = { title: "Referidos" };

type Seller = { user_id: string; status: SellerStatus; requested_at: string; decided_at: string | null };

export default async function CsmReferidos() {
  const { supabase } = await requireCsm();
  const [{ data }, { data: refs }] = await Promise.all([
    supabase.from("referral_sellers").select("user_id,status,requested_at,decided_at").order("requested_at", { ascending: false }),
    supabase.from("referrals").select("*").eq("mode", "cierre").order("created_at", { ascending: false }),
  ]);
  const sellers = (data ?? []) as Seller[];
  const sales = (refs ?? []) as Referral[];
  const ids = [...new Set([...sellers, ...sales].map((r) => r.user_id))];
  const { data: people } = ids.length ? await supabase.from("profiles").select("id,full_name").in("id", ids) : { data: [] };
  const names = new Map((people ?? []).map((p) => [p.id as string, (p.full_name as string) || "Sin nombre"]));
  const name = (id: string) => <Link href={`/seguimiento/${id}`} className="font-semibold hover:underline">{names.get(id) ?? "Alumno"}</Link>;
  const by = (s: SellerStatus) => sellers.filter((x) => x.status === s);
  const waiting = by("pendiente");

  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <h1 className="text-[30px] font-semibold tracking-[-0.03em]">Referidos</h1>
        <p className="text-ink-muted mt-1">Quién puede cerrar ventas al 20 %. Solo los admitidos ven los enlaces de pago.</p>
      </div>
      <div className="space-y-3">
        {waiting.map((r) => (
          <section key={r.user_id} className="feed-card p-5 space-y-4">
            <div><p className="text-[17px]">{name(r.user_id)} quiere vender</p><p className="text-sm text-ink-muted">Lo pidió {timeAgo(r.requested_at)}</p></div>
            <Decide id={r.user_id} />
          </section>
        ))}
        {waiting.length === 0 && <p className="text-ink-muted">No hay nadie esperando.</p>}
      </div>
      {([["aceptado", "Admitidos"], ["rechazado", "Sin acceso"]] as const).map(([s, title]) => by(s).length > 0 && (
        <section key={s} className="space-y-2">
          <h2 className="font-semibold text-lg tracking-[-0.02em]">{title}</h2>
          <ul className="feed-card px-5 divide-y divide-line">
            {by(s).map((r) => <li key={r.user_id} className="py-3 flex flex-wrap items-center justify-between gap-3">{name(r.user_id)}<Change id={r.user_id} admitted={s === "aceptado"} /></li>)}
          </ul>
        </section>
      ))}
      {sales.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold text-lg tracking-[-0.02em]">Ventas que llevan ellos</h2>
          <ul className="feed-card px-5 divide-y divide-line">
            {sales.map((r) => (
              <li key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <p>{r.name} <span className="text-sm text-ink-muted">de</span> {name(r.user_id)}</p>
                <p className="text-sm text-ink-muted">{r.ready_at && r.status !== "cerrado" && r.status !== "perdido" ? "Dice que ha pagado" : STATUS[r.status]} · {timeAgo(r.created_at)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
