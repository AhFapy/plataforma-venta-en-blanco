import { PlayCircle } from "lucide-react";
import { eur, fmtDay } from "@/lib/followup";

export type SaleInfo = {
  importe_cents?: number; forma?: string; metodo?: string; cuotas?: number; vendida_el?: string; closer?: string; grabacion?: string; situacion?: string; notas?: string[];
  llamada?: { punto_partida?: string | null; objetivo?: string | null; por_que_compra?: string | null; objeciones?: string[] } | null;
};
const FORMA: Record<string, string> = { unico: "Pago único", externa: "Financiación externa", financiacion: "Financiación interna" };

/** Lo que manda el panel al registrarse la venta: es lo que Javi lee antes de la llamada. */
export function SaleCard({ v }: { v: SaleInfo }) {
  const pago = [FORMA[v.forma ?? ""], v.forma === "financiacion" && v.cuotas ? `${v.cuotas} cuotas` : null, v.metodo].filter(Boolean).join(" · ");
  const rows: [string, string | null | undefined][] = [
    ["Compró", [v.importe_cents ? eur(v.importe_cents / 100) : null, v.vendida_el ? fmtDay(v.vendida_el) : null].filter(Boolean).join(" · ")],
    ["Forma de pago", pago], ["Quién cerró", v.closer], ["Punto de partida", v.llamada?.punto_partida ?? v.situacion],
    ["Objetivo", v.llamada?.objetivo], ["Por qué compra", v.llamada?.por_que_compra],
  ];
  return (
    <section className="card p-6 space-y-4">
      <p className="label">La venta</p>
      <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-3 text-[15px]">
        {rows.filter(([, x]) => x).map(([k, x]) => <div key={k}><dt className="text-sm text-ink-muted">{k}</dt><dd className="break-words">{x}</dd></div>)}
      </dl>
      <div className="space-y-1.5 text-[15px]">
        <p className="text-sm text-ink-muted">Objeciones</p>
        {v.llamada?.objeciones?.length
          ? <ul className="list-disc pl-5 space-y-1 break-words">{v.llamada.objeciones.map((x, i) => <li key={i}>{x}</li>)}</ul>
          : <p className="text-ink-faint">{v.llamada ? "No salió ninguna en la llamada de cierre." : "Aparecerán cuando el closer enlace la grabación del cierre."}</p>}
      </div>
      {v.notas?.length ? (
        <div className="space-y-1.5 text-[15px]"><p className="text-sm text-ink-muted">Notas del equipo de ventas</p>{v.notas.map((x, i) => <p key={i} className="whitespace-pre-line break-words">{x}</p>)}</div>
      ) : null}
      {v.grabacion && /^https?:\/\//.test(v.grabacion) && <a href={v.grabacion} target="_blank" rel="noreferrer" className="btn btn-ghost !py-2"><PlayCircle size={15} /> Ver la llamada de cierre</a>}
    </section>
  );
}
