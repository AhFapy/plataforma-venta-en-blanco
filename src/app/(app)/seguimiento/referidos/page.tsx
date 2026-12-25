import Link from "next/link";
import { requireCsm } from "@/lib/auth";
import { STATUS, type Referral } from "@/lib/referidos";
import { timeAgo } from "@/lib/utils";
import { Decide } from "./Decide";

export const metadata = { title: "Referidos" };

const digits = (p: string) => { const d = p.replace(/\D/g, ""); return d.length === 9 ? `34${d}` : d; };

export default async function CsmReferidos() {
  const { supabase } = await requireCsm();
  const { data } = await supabase.from("referrals").select("*").eq("mode", "cierre").order("created_at", { ascending: false });
  const list = (data ?? []) as Referral[];
  const ids = [...new Set(list.map((r) => r.user_id))];
  const { data: people } = ids.length ? await supabase.from("profiles").select("id,full_name").in("id", ids) : { data: [] };
  const names = new Map((people ?? []).map((p) => [p.id as string, (p.full_name as string) || "Sin nombre"]));
  const waiting = list.filter((r) => r.approval === "pendiente" && (r.status === "registrado" || r.status === "agendado"));
  const rest = list.filter((r) => !waiting.includes(r));

  const Who = ({ r }: { r: Referral }) => (
    <div>
      <p className="font-semibold text-[17px]"><Link href={`/seguimiento/${r.user_id}`} className="hover:underline">{names.get(r.user_id) ?? "Alumno"}</Link> quiere cerrar a {r.name}</p>
      <p className="text-sm text-ink-muted"><a className="underline" href={`https://wa.me/${digits(r.phone)}`} target="_blank" rel="noreferrer">{r.phone}</a> · {timeAgo(r.created_at)}</p>
    </div>
  );

  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <h1 className="text-[30px] font-semibold tracking-[-0.03em]">Referidos</h1>
        <p className="text-ink-muted mt-1">Alumnos que quieren cerrar ellos a un amigo. Al aceptar, ven los enlaces de pago.</p>
      </div>
      <div className="space-y-3">
        {waiting.map((r) => <section key={r.id} className="feed-card p-5 space-y-4"><Who r={r} /><Decide id={r.id} /></section>)}
        {waiting.length === 0 && <p className="text-ink-muted">No hay nadie esperando.</p>}
      </div>
      {rest.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold text-lg tracking-[-0.02em]">Ya decididos</h2>
          <ul className="feed-card px-5 divide-y divide-line">
            {rest.map((r) => (
              <li key={r.id} className="py-4 flex flex-wrap items-center justify-between gap-3">
                <Who r={r} />
                <p className="text-sm text-ink-muted">{r.approval === "rechazado" ? "Rechazado" : r.ready_at && r.status !== "cerrado" ? "Dice que ha pagado" : r.status === "registrado" ? "Aceptado" : STATUS[r.status]}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
