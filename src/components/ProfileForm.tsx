"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { saveProfile } from "@/app/profile-actions";
import type { Profile } from "@/lib/types";

const SITUATIONS = [
  "Empiezo desde cero en ventas",
  "Tengo trabajo y quiero cambiar",
  "Ya vendo y quiero ganar más",
  "Estudio",
  "Otra",
];

export function ProfileForm({ profile, submitLabel, children }: { profile: Profile; submitLabel: string; children?: React.ReactNode }) {
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const initSit = profile.situation ?? "";
  const otherInit = initSit.startsWith("Otra: ") ? initSit.slice(6) : "";
  const [situation, setSituation] = useState(initSit.startsWith("Otra") ? "Otra" : initSit);

  return (
    <form
      action={(fd) =>
        start(async () => {
          setError(null); setSaved(false);
          const objs = [0, 1, 2].map((i) => String(fd.get(`objective${i}`) ?? ""));
          if (!objs.some((o) => /\d/.test(o))) {
            setError("Al menos uno de tus 3 objetivos tiene que llevar un número (por ejemplo: «Facturar 1.500 € al mes» o «Cerrar 3 clientes»).");
            return;
          }
          const res = await saveProfile(fd);
          if (res.error) { setError(res.error); return; }
          if (res.first) { router.replace("/"); router.refresh(); return; }
          setSaved(true);
        })
      }
      className="space-y-10"
    >
      <section className="space-y-4">
        <p className="label">Sobre ti</p>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Nombre y apellidos"><input name="full_name" className="input" required defaultValue={profile.full_name ?? ""} /></Field>
          <Field label="Teléfono (WhatsApp)"><input name="phone" type="tel" className="input" required minLength={6} defaultValue={profile.phone ?? ""} placeholder="+34 …" /></Field>
        </div>
        <Field label="Preséntate en dos líneas">
          <textarea name="bio" className="input min-h-24" required maxLength={600} defaultValue={profile.bio ?? ""} placeholder="A qué te dedicas, de dónde eres, por qué estás aquí" />
        </Field>
      </section>

      <section className="space-y-4">
        <p className="label">Tu punto de partida</p>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Situación actual">
            <select name="situation" className="input" value={situation} onChange={(e) => setSituation(e.target.value)} required>
              <option value="" disabled>Elige una</option>
              {SITUATIONS.map((s) => <option key={s}>{s}</option>)}
            </select>
            {situation === "Otra" && (
              <input name="situation_other" className="input mt-2 fade-in" required autoFocus defaultValue={otherInit} placeholder="¿Cuál es tu situación?" maxLength={80} />
            )}
          </Field>
          <Field label="Horas a la semana que puedes dedicar">
            <input name="weekly_hours" type="number" min={1} max={80} className="input" defaultValue={profile.weekly_hours ?? ""} required />
          </Field>
        </div>
        <Field label="¿Qué quieres conseguir en estos 6 meses?">
          <textarea name="goal" className="input min-h-20" defaultValue={profile.goal ?? ""} required />
        </Field>
        <Field label="¿Qué te da miedo o qué te ha frenado hasta ahora?">
          <textarea name="fears" className="input min-h-20" maxLength={600} defaultValue={profile.fears ?? ""} required placeholder="Sé sincero. Solo lo lee el equipo que te acompaña." />
        </Field>
      </section>

      <section className="space-y-4">
        <p className="label">Tus 3 objetivos</p>
        <p className="text-sm text-ink-muted -mt-2">Los verás cada día al entrar. <b className="text-ink">Al menos uno tiene que llevar un número</b> para poder medirlo: facturación, clientes, llamadas…</p>
        {[0, 1, 2].map((i) => (
          <input key={i} name={`objective${i}`} className="input" required defaultValue={profile.objectives[i] ?? ""}
            placeholder={["Ej.: Facturar 1.500 € al mes", "Ej.: Cerrar mis 3 primeros clientes", `Objetivo ${i + 1}`][i]} />
        ))}
      </section>

      <section className="space-y-4">
        <p className="label">3 puntos a mejorar</p>
        {[0, 1, 2].map((i) => (
          <input key={i} name={`improvement${i}`} className="input" required defaultValue={profile.improvements[i] ?? ""} placeholder={`Punto ${i + 1}`} />
        ))}
      </section>

      {children}

      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="flex items-center gap-4">
        <button className="btn btn-dark" disabled={pending}>{pending ? "Guardando…" : submitLabel} <ArrowRight size={16} /></button>
        {saved && <span className="text-sm text-brand">Guardado</span>}
      </div>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
    </label>
  );
}
