import { PlayCircle } from "lucide-react";
import { POINTS, type Onboarding, type OnboardingFeedback } from "@/lib/onboardings";

/** Resumen, puntos, motivos de compra y grabación de un onboarding. */
export function OnboardingBody({ o, feedback }: { o: Onboarding; feedback?: OnboardingFeedback | null }) {
  // El resumen de Fathom viene en markdown: se quitan las marcas, no hace falta más
  const text = (o.summary ?? "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/^#+\s*/gm, "").replace(/\*\*/g, "").trim();
  return (
    <div className="space-y-4">
      {o.notes && (
        <div className="space-y-1 text-[15px]">
          <p className="text-sm text-ink-muted">Notas de Javi</p>
          <p className="whitespace-pre-line break-words">{o.notes}</p>
        </div>
      )}
      {text && <p className="text-[15px] whitespace-pre-line break-words">{text}</p>}
      {o.points && (
        <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-3 text-[15px]">
          {POINTS.filter(([k]) => o.points?.[k]).map(([k, label]) => (
            <div key={k}><dt className="text-sm text-ink-muted">{label}</dt><dd className="break-words">{o.points![k]}</dd></div>
          ))}
        </dl>
      )}
      {o.reasons.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-sm text-ink-muted">Por qué nos ha comprado</p>
          <ul className="space-y-1.5 text-[15px]">
            {o.reasons.map((r, i) => <li key={i} className="break-words">{r.motivo}{r.frase && <span className="text-ink-muted"> · «{r.frase}»</span>}</li>)}
          </ul>
        </div>
      )}
      {feedback && (
        <div className="space-y-1 text-[15px]">
          <p className="text-sm text-ink-muted">Su feedback de la llamada</p>
          <p className="break-words"><b>{feedback.score} de 5.</b> {feedback.why}</p>
          {feedback.missing && <p className="break-words">Le faltó: {feedback.missing}</p>}
        </div>
      )}
      <a href={o.fathom_url} target="_blank" rel="noreferrer" className="btn btn-ghost !py-2"><PlayCircle size={15} /> Ver la grabación</a>
    </div>
  );
}
