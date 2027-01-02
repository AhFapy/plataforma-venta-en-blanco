"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ActionForm, Field } from "../admin/ActionForm";
import { cancelarSesion, moverSesion } from "./actions";

/** Una sesión: cuándo es, y cambiarla o cancelarla sin tocar el resto. */
export function Sesion({ id, cuando, local, cancelada, movida }: { id: string; cuando: string; local: string; cancelada: boolean; movida: boolean }) {
  const [abierta, setAbierta] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <li className="rounded-[16px] border border-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="min-w-0 text-sm">
          <span className={`capitalize ${cancelada ? "line-through text-ink-faint" : "font-medium"}`}>{cuando}</span>
          {cancelada ? <span className="ml-2 text-red-700">Cancelada</span> : movida && <span className="ml-2 text-ink-muted">Cambiada</span>}
        </p>
        <div className="flex gap-5">
          <button type="button" aria-expanded={abierta} onClick={() => setAbierta(!abierta)} className="min-h-11 text-sm underline underline-offset-4">{cancelada ? "Recuperar" : "Cambiar"}</button>
          {!cancelada && (
            <button
              type="button"
              disabled={pending}
              className="min-h-11 text-sm text-red-700 underline underline-offset-4 disabled:opacity-50"
              onClick={() => {
                if (!confirm("¿Cancelar esta sesión? Se avisa a los alumnos.")) return;
                start(async () => { const r = await cancelarSesion(id); setError(r.error ?? null); if (r.ok) router.refresh(); });
              }}
            >{pending ? "Cancelando…" : "Cancelar"}</button>
          )}
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {abierta && (
        <ActionForm action={moverSesion} submit={cancelada ? "Recuperar y avisar" : "Cambiar y avisar"} className="mt-3">
          <input type="hidden" name="id" value={id} />
          <Field label="Día y hora (España)"><input name="starts_at" type="datetime-local" className="input" defaultValue={local} required /></Field>
        </ActionForm>
      )}
    </li>
  );
}
