"use client";

import { useState, useTransition } from "react";
import { assignOnboarding } from "./actions";

export function Assign({ id, students }: { id: string; students: { id: string; name: string }[] }) {
  const [user, setUser] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <select className="input flex-1 min-w-52" aria-label="Alumno" value={user} onChange={(e) => setUser(e.target.value)}>
          <option value="">¿De qué alumno es?</option>
          {students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <button className="btn btn-dark" disabled={!user || pending} onClick={() => start(async () => { const r = await assignOnboarding(id, user); setError(r.error ?? null); })}>
          {pending ? "Asignando…" : "Asignar"}
        </button>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
