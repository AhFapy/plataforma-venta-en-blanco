import Link from "next/link";
import { requireCsm } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { MINUTES, PARTS, PASS } from "@/lib/examen";
import { StartForm } from "./StartForm";

export const metadata = { title: "Examen" };

export default async function Examen() {
  const { supabase } = await requireCsm();
  const { data: open } = await supabase.rpc("exam_current");
  return (
    <div className="fade-in max-w-3xl">
      <PageHeader label="Examen · Venta en Blanco" title="Treinta minutos para" emphasis="demostrarlo." />
      <p className="text-[17px] text-ink-muted mb-6">Si apruebas, entras en la bolsa de trabajo y recibes tu certificado. Hazlo de una vez, en un sitio tranquilo, con cámara y micrófono.</p>
      <ol className="grid sm:grid-cols-2 gap-3">
        {PARTS.map((p, i) => (
          <li key={p.key} className="feed-card p-5 space-y-1.5">
            <p className="label flex justify-between"><span>Parte {i + 1}</span><span className="tabular-nums">unos {p.min} min · {p.weight} %</span></p>
            <h2 className="font-semibold text-[19px] tracking-[-0.02em]">{p.title}</h2>
            <p className="text-[15px] text-ink-muted">{p.desc}</p>
          </li>
        ))}
      </ol>
      <p className="mt-5 text-[15px]">Apruebas con un <b>{PASS.total} %</b> en total y al menos un <b>{PASS.llamada} %</b> en la llamada y en la voz.</p>
      <p className="text-[15px] text-ink-muted">Tienes {MINUTES} minutos para las cuatro partes. El reloj sale arriba, arranca con la primera y no para, ni entre partes ni aunque cierres la página. La cámara tiene que estar encendida todo el rato; no se graba.</p>
      <div className="mt-8">
        {open ? (
          <div className="space-y-3">
            <p className="text-[17px] font-medium">Tienes un examen a medias.</p>
            <Link href={`/examen/${open}`} className="btn btn-dark min-h-11">Seguir con el examen</Link>
          </div>
        ) : <StartForm />}
      </div>
      <Link href="/seguimiento/examen" className="mt-6 inline-block text-sm text-ink-muted hover:text-ink">← Volver</Link>
    </div>
  );
}
