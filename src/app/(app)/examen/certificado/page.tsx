import Image from "next/image";
import { notFound } from "next/navigation";
import { requireCsm } from "@/lib/auth";
import type { ExamResult } from "@/lib/examen";
import { CertActions } from "./CertActions";

export const metadata = { title: "Certificado" };

export default async function Certificado({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  const { supabase, profile } = await requireCsm();
  let name = profile.full_name ?? "", date = new Date(), code = "MUESTRA";
  if (id) {
    const { data } = await supabase.rpc("exam_result", { p_id: id });
    const r = data as ExamResult | null;
    if (!r || r.status !== "apto" || !r.code) notFound();
    name = r.name ?? ""; date = new Date(r.graded_at!); code = r.code;
  }
  return (
    <div className="cert-page fixed inset-0 z-50 overflow-auto bg-bg-badge">
      <CertActions back={id ? `/examen/${id}` : "/seguimiento/examen"} />
      <div className="cert-wrap">
        <article className="cert">
          <div className="cert-in">
            <header>
              <span className="cert-iso"><Image src="/isotipo.png" alt="" width={60} height={45} /></span>
              <p>Venta en <i>Blanco</i><small>by Trud Sales</small></p>
            </header>
            <div className="cert-body">
              <p className="cert-kind">Certificado en Ventas, Conciencia y Comunicación</p>
              <h1>{name}</h1>
              <p className="cert-text">ha completado la formación del programa Venta en Blanco y ha superado su examen: situaciones reales, análisis de llamada, llamada completa y manejo de objeciones en voz.</p>
            </div>
            <footer>
              <div><span /><b>Javier Marco</b><small>CEO de Trud Sales</small></div>
              <div><span /><b>Ahmed Mirza</b><small>COO de Trud Sales</small></div>
              <div className="cert-meta"><b>{new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" }).format(date)}</b><small>Código {code}</small></div>
            </footer>
          </div>
          <span className="cert-sample" aria-hidden>MUESTRA</span>
        </article>
      </div>
    </div>
  );
}
