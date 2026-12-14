import Link from "next/link";
import { CalendarDays, Crown, MessageCircle, PhoneCall, Target, TrendingUp, Users, Wallet } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { FASE3_CAP } from "@/lib/retos";
import { eur } from "@/lib/followup";

export const metadata = { title: "Retos" };

// Explicación para alumnos de los retos mensuales (reunión Ona/Ahmed, 9 dic 2026).
// Las reglas que calculan los ganadores están en src/lib/retos.ts: si cambian allí, cambiarlas también aquí.

type Prize = { icon: typeof Crown; title: string; text: string };
type Fase = {
  n: number; name: string; who: string; goal: string; metric: string; metricIcon: typeof Crown;
  how: string[]; prizes: Prize[]; rules?: string[]; tone: string; chip: string;
};

const FASES: Fase[] = [
  {
    n: 1, name: "Formación y roleplays", who: "Estás viendo la formación y aún no tienes proyecto.", goal: "Conseguir tu primer proyecto",
    metric: "Roleplays hechos", metricIcon: Target,
    how: [
      "Cada semana (de lunes a domingo) cuenta cuántos roleplays haces.",
      "Quien más roleplays haga en la semana gana esa semana.",
      "Al acabar el mes se suman todas las semanas para ver quién ha hecho más en el mes.",
    ],
    prizes: [
      { icon: Users, title: "Mentoría grupal de fin de mes", text: "Los ganadores de cada semana entran en una mentoría grupal a final de mes." },
      { icon: Wallet, title: "50 € para el que más haga en el mes", text: "Quien más roleplays acumule en todo el mes se lleva 50 €." },
    ],
    tone: "bg-bg-badge text-ink", chip: "bg-bg-badge text-ink",
  },
  {
    n: 2, name: "Primer proyecto", who: "Ya estás en un proyecto, como setter o como closer.", goal: "Pasar de 0 a 1.000 € al mes",
    metric: "Llamadas agendadas (setters) · llamadas hechas (closers)", metricIcon: PhoneCall,
    how: [
      "Si eres setter, cuentan las llamadas que agendas.",
      "Si eres closer, cuentan las llamadas que haces.",
      "Se suma todo el mes. Gana el setter con más agendas y el closer con más llamadas.",
    ],
    prizes: [
      { icon: Crown, title: "Mentoría 1 a 1 con Javi", text: "El mejor setter y el mejor closer del mes tienen una mentoría individual con Javi." },
    ],
    tone: "bg-brand-soft text-brand-deep", chip: "bg-brand-soft text-brand-deep",
  },
  {
    n: 3, name: "Escalar", who: "Ya facturas y quieres crecer.", goal: `Pasar de 1.000 a ${eur(FASE3_CAP)} al mes`,
    metric: "Facturación de la semana", metricIcon: TrendingUp,
    how: [
      "Cada semana cuenta lo que facturas.",
      "Quien más facture en la semana gana esa semana.",
    ],
    prizes: [
      { icon: Users, title: "Mentoría grupal de 4", text: "Los ganadores de cada semana entran en una mentoría grupal a final de mes." },
    ],
    rules: [
      `Si en el mes ya pasas de ${eur(FASE3_CAP)}, no entras: el reto es para quien está subiendo.`,
      "Si estuviste en la mentoría grupal de Fase 3 el mes pasado, este mes no puedes repetir. Así le toca a más gente.",
    ],
    tone: "bg-ink text-bg", chip: "bg-ink text-bg",
  },
];

export default async function Retos() {
  await requireMember();

  return (
    <div className="fade-in max-w-4xl">
      <PageHeader title="Retos" emphasis="del mes." />

      <section className="rounded-[24px] bg-bg-dark on-dark text-[#f5f4ef] p-6 sm:p-8 space-y-4">
        <p className="text-sm text-[#a4a8a4]">Cómo funciona</p>
        <h2 className="text-[26px] sm:text-[32px] leading-[1.08] font-semibold tracking-[-0.03em] max-w-2xl">
          Cada mes hay un reto para cada fase. <span className="em">Compites con los que están en tu mismo punto.</span>
        </h2>
        <div className="grid sm:grid-cols-3 gap-3 pt-2">
          {[
            { icon: Target, t: "Tu fase decide tu reto", d: "Ona te asigna la fase según dónde estás. Si crees que no es la tuya, díselo." },
            { icon: MessageCircle, t: "Cada semana, tus números", d: "Ona te escribe cada semana para que le pases tus números. Si no los pasas, no cuentan." },
            { icon: CalendarDays, t: "Las semanas van de lunes a domingo", d: "Al acabar el mes se cierran los ganadores y se reparten los premios." },
          ].map(({ icon: Icon, t, d }) => (
            <div key={t} className="rounded-[16px] bg-white/5 p-4 space-y-1.5">
              <Icon size={18} className="text-accent" />
              <p className="font-semibold">{t}</p>
              <p className="text-sm text-[#a4a8a4]">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <nav className="flex flex-wrap gap-2 my-6">
        {FASES.map((f) => (
          <a key={f.n} href={`#fase-${f.n}`} className={`rounded-full px-4 py-2 text-sm font-medium ${f.chip}`}>Fase {f.n} · {f.name}</a>
        ))}
      </nav>

      <div className="space-y-5">
        {FASES.map((f) => {
          const MetricIcon = f.metricIcon;
          return (
            <section key={f.n} id={`fase-${f.n}`} className="feed-card p-6 sm:p-7 space-y-5 scroll-mt-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <span className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${f.tone}`}>Fase {f.n}</span>
                  <h3 className="text-[24px] font-semibold tracking-[-0.03em]">{f.name}</h3>
                  <p className="text-ink-muted">{f.who}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-ink-faint">Objetivo de la fase</p>
                  <p className="font-semibold">{f.goal}</p>
                </div>
              </div>

              <div className="rounded-[16px] bg-bg-badge/60 p-4 flex items-center gap-3">
                <span className="grid place-items-center w-10 h-10 rounded-full bg-brand text-white shrink-0"><MetricIcon size={18} /></span>
                <div>
                  <p className="text-xs text-ink-faint">Lo que cuenta</p>
                  <p className="font-semibold">{f.metric}</p>
                </div>
              </div>

              <div>
                <p className="label mb-3">Cómo se gana</p>
                <ol className="space-y-2">
                  {f.how.map((h, i) => (
                    <li key={h} className="flex gap-3 text-[15px]">
                      <span className="w-6 h-6 rounded-full bg-bg-badge text-ink-muted text-xs font-semibold grid place-items-center shrink-0 mt-0.5">{i + 1}</span>
                      <span>{h}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div>
                <p className="label mb-3">Premio</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  {f.prizes.map(({ icon: Icon, title, text }) => (
                    <div key={title} className="rounded-[16px] border border-line p-4 space-y-1.5">
                      <Icon size={18} className="text-brand" />
                      <p className="font-semibold">{title}</p>
                      <p className="text-sm text-ink-muted">{text}</p>
                    </div>
                  ))}
                </div>
              </div>

              {f.rules && (
                <div>
                  <p className="label mb-3">A tener en cuenta</p>
                  <ul className="space-y-2">
                    {f.rules.map((r) => <li key={r} className="text-[15px] text-ink-muted pl-4 border-l-2 border-line">{r}</li>)}
                  </ul>
                </div>
              )}
            </section>
          );
        })}
      </div>

      <p className="mt-6 text-sm text-ink-faint">
        Los retos son aparte de los puntos del <Link href="/ranking" className="underline hover:text-ink">ranking</Link>: puedes ganar en los dos.
      </p>
    </div>
  );
}
