import { requireAdmin } from "@/lib/auth";
import { STATUS, commission, euros, type PayLink, type Referral } from "@/lib/referidos";
import { fmtDate } from "@/lib/utils";
import { ActionForm, Field } from "../ActionForm";
import { addReferral, savePayLinks, saveReferral } from "./actions";

export const metadata = { title: "Referidos" };

const amount = (c: number) => (c ? (c / 100).toFixed(2).replace(".", ",") : "");

const days = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);

function Mode({ value }: { value?: string }) {
  return <select name="mode" className="input" defaultValue={value ?? "agenda"}><option value="agenda">Lo cierra el equipo · 10 %</option><option value="cierre">Lo cierra el alumno · 20 %</option></select>;
}
function Status({ value }: { value: string }) {
  return <select name="status" className="input" defaultValue={value}>{Object.entries(STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>;
}

export default async function AdminReferidos() {
  const { supabase } = await requireAdmin();
  const [{ data }, { data: people }, { data: codes }, { data: links }] = await Promise.all([
    supabase.from("referrals").select("*").order("created_at", { ascending: false }),
    supabase.from("profiles").select("id,full_name").eq("active", true).order("full_name"),
    supabase.from("referral_codes").select("user_id,code,clicks").gt("clicks", 0).order("clicks", { ascending: false }),
    supabase.from("referral_pay_links").select("*").order("position"),
  ]);
  const list = (data ?? []) as Referral[];
  const names = new Map((people ?? []).map((p) => [p.id as string, (p.full_name as string) || "Sin nombre"]));
  const who = (id: string) => names.get(id) ?? "Alumno inactivo";
  const due = list.reduce((a, r) => a + Math.max(0, commission(r) - r.paid_cents), 0);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-[30px] font-semibold tracking-[-0.03em]">Referidos</h1>
        <p className="text-ink-muted mt-1 max-w-2xl">Pendiente de pagar: <span className="font-semibold text-ink">{euros(due)}</span>. Pon lo cobrado y la comisión sale sola. En GHL y en el panel, el código del alumno sale en utm_source. Si el lead ya estaba en el CRM, utm_source conserva su origen anterior: mira el código en la URL de entrada.</p>
      </div>

      <details className="card p-5">
        <summary className="cursor-pointer font-medium">Enlaces de pago que ve el alumno al aceptarle Ona</summary>
        <ActionForm action={savePayLinks} className="mt-5">
          <div className="space-y-2">
            {((links ?? []) as PayLink[]).map((l) => <label key={l.id} className="flex items-center gap-2"><input type="checkbox" name="active" value={l.id} defaultChecked={l.active} /> {l.label}</label>)}
          </div>
        </ActionForm>
      </details>

      <details className="card p-5">
        <summary className="cursor-pointer font-medium">Añadir uno a mano</summary>
        <ActionForm action={addReferral} submit="Añadir" resetOnOk className="mt-5">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Alumno que lo trae"><select name="user_id" className="input" required defaultValue=""><option value="" disabled>Elige</option>{(people ?? []).map((p) => <option key={p.id} value={p.id}>{p.full_name || "Sin nombre"}</option>)}</select></Field>
            <Field label="Quién cierra"><Mode /></Field>
            <Field label="Nombre del referido"><input name="name" className="input" required /></Field>
            <Field label="Teléfono"><input name="phone" className="input" required /></Field>
            <Field label="Estado"><Status value="agendado" /></Field>
          </div>
        </ActionForm>
      </details>

      <div className="space-y-3">
        {list.map((r) => (
          <details key={r.id} className="card p-5">
            <summary className="cursor-pointer flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-medium">{r.name}</span>
              <span className={`badge ${r.status === "cerrado" ? "!bg-brand !text-white" : ""}`}>{STATUS[r.status]}</span>
              {r.ready_at && r.status !== "cerrado" && r.status !== "perdido" && <span className="badge !bg-accent-soft !text-brand-deep">Dice que ha pagado</span>}
              {r.mode === "cierre" && r.approval !== "aceptado" && <span className="badge">{r.approval === "pendiente" ? "Esperando a Ona" : "Rechazado"}</span>}
              {r.mode === "cierre" && r.approval === "aceptado" && !r.ready_at && (r.status === "registrado" || r.status === "agendado") && days(r.touched_at) >= 7 && <span className="badge !bg-red-100 !text-red-800">{days(r.touched_at)} días sin novedades</span>}
              <span className="text-sm text-ink-muted">de {who(r.user_id)} · {fmtDate(r.created_at)}</span>
              {r.collected_cents > 0 && <span className="text-sm font-medium text-brand">{euros(commission(r))}{r.paid_cents >= commission(r) ? " · pagada" : ""}</span>}
            </summary>
            <ActionForm action={saveReferral} className="mt-5">
              <input type="hidden" name="id" value={r.id} />
              <p className="text-sm text-ink-muted mb-4">Teléfono: <a className="underline" href={`tel:${r.phone.replace(/[^\d+]/g, "")}`}>{r.phone}</a></p>
              <div className="grid sm:grid-cols-2 gap-4">
                <Field label="Estado"><Status value={r.status} /></Field>
                <Field label="Quién cierra"><Mode value={r.mode} /></Field>
                <Field label="Cobrado hasta hoy (€)"><input name="collected" inputMode="decimal" className="input" defaultValue={amount(r.collected_cents)} /></Field>
                <Field label="Comisión ya pagada al alumno (€)"><input name="paid" inputMode="decimal" className="input" defaultValue={amount(r.paid_cents)} /></Field>
              </div>
            </ActionForm>
          </details>
        ))}
        {list.length === 0 && <p className="text-ink-muted">Aún no hay referidos.</p>}
      </div>

      {(codes ?? []).length > 0 && (
        <section className="card p-5 space-y-3">
          <p className="label">Enlaces abiertos</p>
          <ul className="space-y-2 text-sm">
            {(codes ?? []).map((c) => <li key={c.user_id} className="flex justify-between gap-3"><span>{who(c.user_id)} <span className="text-ink-faint">/r/{c.code}</span></span><span className="tabular-nums">{c.clicks}</span></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
