import Link from "next/link";
import { requireCsm } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { PARTS, PASS } from "@/lib/examen";
import { examStart } from "./actions";
import { StartButton } from "./StartButton";

export const metadata = { title: "Examen" };

export default async function Examen({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireCsm();
  const { error } = await searchParams;
  return (
    <div className="fade-in max-w-3xl">
      <PageHeader label="Examen · Venta en Blanco" title="Treinta minutos para" emphasis="demostrarlo." />
      <p className="text-[17px] text-ink-muted mb-6">Si apruebas, entras en la bolsa de trabajo y recibes tu certificado. Hazlo de una vez, en un sitio tranquilo y con micrófono.</p>
      <ol className="grid sm:grid-cols-2 gap-3">
        {PARTS.map((p, i) => (
          <li key={p.key} className="feed-card p-5 space-y-1.5">
            <p className="label flex justify-between"><span>Parte {i + 1}</span><span className="tabular-nums">{p.min} min · {p.weight} %</span></p>
            <h2 className="font-semibold text-[19px] tracking-[-0.02em]">{p.title}</h2>
            <p className="text-[15px] text-ink-muted">{p.desc}</p>
          </li>
        ))}
      </ol>
      <p className="mt-5 text-[15px]">Apruebas con un <b>{PASS.total} %</b> en total y al menos un <b>{PASS.llamada} %</b> en la llamada y en la voz.</p>
      <p className="text-[15px] text-ink-muted">Entre parte y parte puedes respirar. Dentro de cada una, el reloj no para aunque cierres la página.</p>
      {error && <p className="mt-4 text-sm text-red-700">No se ha podido empezar. Inténtalo de nuevo.</p>}
      <div className="mt-7 flex flex-wrap gap-3">
        <form action={examStart}><StartButton /></form>
        <Link href="/seguimiento/examen" className="btn btn-ghost">Volver</Link>
      </div>
    </div>
  );
}
