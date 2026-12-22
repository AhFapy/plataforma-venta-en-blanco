"use client";

import { useOptimistic, useState, useTransition } from "react";
import { setCirculo } from "../actions";

/** Marca o desmarca a un alumno como miembro del Círculo privado. */
export function CirculoToggle({ id, name, on }: { id: string; name: string; on: boolean }) {
  const [pending, start] = useTransition();
  const [value, setValue] = useOptimistic(on);
  const [error, setError] = useState<string | null>(null);

  return (
    <div>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        aria-label={`Círculo privado: ${name}`}
        disabled={pending}
        onClick={() => {
          if (value && !confirm(`¿Quitar a ${name} del Círculo privado?`)) return;
          start(async () => {
            setValue(!value);
            const r = await setCirculo(id, !value);
            setError(r.error ?? null);
          });
        }}
        className={`relative block h-6 w-11 rounded-full transition-colors ${value ? "bg-brand" : "bg-ink/15"}`}
      >
        <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${value ? "translate-x-5" : ""}`} />
      </button>
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}
