import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { MINUTES, PARTS, PASS, ROLEPLAYS, type ExamInfo } from "@/lib/examen";
import { isCsmRole } from "@/lib/types";
import { fmtDate } from "@/lib/utils";
import { ProgressBar } from "@/components/Progress";
import { StartForm } from "./StartForm";

export const metadata = { title: "Examen" };

export default async function Examen() {
  const { supabase, profile } = await requireMember();
  const [{ data: open }, { data }] = await Promise.all([supabase.rpc("exam_current"), supabase.rpc("exam_info")]);
  const info = data as ExamInfo | null;
  const staff = isCsmRole(profile.role);
  const last = staff ? null : info?.last ?? null;
  const box = "feed-card p-5 sm:p-6 space-y-4";
  return (
    <div className="fade-in max-w-3xl">
      <PageHeader label="Examen · Venta en Blanco" title="Treinta minutos para" emphasis="demostrarlo." />
      <p className="text-[17px] text-ink-muted mb-6">Si apruebas, entras en la bolsa de trabajo y recibes tu certificado a los 2 días. Hazlo de una vez, en un sitio tranquilo, con cámara y micrófono.</p>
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
        ) : !info ? (
          <p className="text-red-700">No se ha podido cargar. Recarga la página.</p>
        ) : staff ? <StartForm /> : info.exempt ? (
          <div className={box}>
            <p className="badge">Aprobado</p>
            <p className="text-[19px] font-semibold tracking-[-0.02em]">Tú ya estabas dentro: no tienes que hacer el examen.</p>
            <Link href="/comunidad/bolsa-de-trabajo" className="btn btn-dark min-h-11">Ir a la bolsa de trabajo</Link>
          </div>
        ) : last?.status === "apto" ? (
          <div className={box}>
            <p className="badge">Aprobado</p>
            <p className="text-[19px] font-semibold tracking-[-0.02em]">Ya lo has aprobado.</p>
            <Link href={`/examen/${last.id}`} className="btn btn-dark min-h-11">Ver mi resultado y mi certificado</Link>
          </div>
        ) : last?.status === "entregado" || last?.status === "corrigiendo" ? (
          <div className={box}>
            <p className="badge">Entregado</p>
            <p className="text-[19px] font-semibold tracking-[-0.02em]">Ya lo has hecho. La respuesta te llega a los 2 días, aquí y a tu correo.</p>
          </div>
        ) : last?.status === "no_apto" && last.retry_at && new Date(last.retry_at) > new Date() ? (
          <div className={box}>
            <p className="text-[19px] font-semibold tracking-[-0.02em]">Esta vez no has aprobado. Puedes repetirlo a partir del {fmtDate(last.retry_at)}.</p>
            <Link href={`/examen/${last.id}`} className="btn btn-dark min-h-11">Ver qué repasar</Link>
          </div>
        ) : !info.ready ? (
          <div className={box}>
            <p className="text-[19px] font-semibold tracking-[-0.02em]">Se abre cuando termines los módulos 1 a 9, hasta Objeciones.</p>
            <ProgressBar value={info.done / info.need} />
            <p className="text-[15px] text-ink-muted">Llevas {info.done} de {info.need} clases. Ve preparando también {ROLEPLAYS} roleplays grabados con Fathom: te pediremos los enlaces.</p>
            <Link href="/formacion" className="btn btn-dark min-h-11">Seguir con la formación</Link>
          </div>
        ) : <StartForm />}
      </div>
      {staff && <Link href="/seguimiento/examen" className="mt-6 inline-block text-sm text-ink-muted hover:text-ink">← Volver</Link>}
    </div>
  );
}
