"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Bell, X } from "lucide-react";
import { pendingSellers, type PendingSeller } from "@/app/seller-alert-actions";
import { Decide } from "@/app/(app)/seguimiento/referidos/Decide";
import { timeAgo } from "@/lib/utils";

const KEY = "solicitudes-vistas";
const mark = (s: PendingSeller) => `${s.id}:${s.at}`;
function readSeen(): string[] { try { return JSON.parse(sessionStorage.getItem(KEY) ?? "[]"); } catch { return []; } }

/** Solo para la CSM: ventana con cada solicitud nueva y, si la aparta, un botón fijo hasta que la resuelva. */
export function SellerAlert() {
  const [items, setItems] = useState<PendingSeller[]>([]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    try {
      const list = await pendingSellers();
      setItems(list);
      const seen = readSeen();
      if (!list.length) setOpen(false);
      else if (list.some((s) => !seen.includes(mark(s)))) setOpen(true);
    } catch { /* sin conexión: se reintenta en la siguiente vuelta */ }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    document.addEventListener("visibilitychange", load);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", load); };
  }, [load]);

  const later = useCallback(() => {
    try { sessionStorage.setItem(KEY, JSON.stringify(items.map(mark))); } catch {}
    setOpen(false);
  }, [items]);

  useEffect(() => {
    if (!open) return;
    box.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") later(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, later]);

  if (!items.length) return null;
  const n = items.length;
  const title = n === 1 ? "Un alumno quiere vender al 20 %" : `${n} alumnos quieren vender al 20 %`;

  if (!open) return createPortal(
    <button type="button" onClick={() => setOpen(true)} className="pop-in fixed z-[80] right-4 bottom-[calc(6rem+env(safe-area-inset-bottom))] lg:right-8 lg:bottom-8 flex items-center gap-2.5 rounded-full bg-accent text-on-accent font-semibold pl-4 pr-5 py-3.5 shadow-2xl">
      <Bell size={18} className="ring-bell" /> {n === 1 ? "1 solicitud pendiente" : `${n} solicitudes pendientes`}
    </button>,
    document.body
  );

  return createPortal(
    <div className="fixed inset-0 z-[95] overflow-y-auto bg-black/60 backdrop-blur-sm fade-in">
      <div className="min-h-full grid place-items-center p-4">
        <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="pop-in relative w-full max-w-md rounded-[24px] overflow-hidden bg-surface shadow-2xl outline-none">
          <div className="bg-bg-dark on-dark text-[#f5f4ef] p-6 space-y-4">
            <button type="button" onClick={later} className="absolute top-4 right-4 grid place-items-center w-11 h-11 rounded-full bg-white/10 hover:bg-white/20" aria-label="Cerrar"><X size={18} /></button>
            <span className="grid place-items-center w-14 h-14 rounded-full bg-accent text-on-accent"><Bell size={26} className="ring-bell" /></span>
            <h2 className="text-[28px] leading-[1.08] font-semibold tracking-[-0.035em]">{title}</h2>
            <p className="text-white/70">Si le admites, verá los enlaces de pago y cerrará él las ventas.</p>
          </div>
          <ul className="px-6 divide-y divide-line">
            {items.map((s) => (
              <li key={s.id} className="py-5 space-y-3">
                <div><p className="font-semibold text-[17px]">{s.name}</p><p className="text-sm text-ink-muted">Lo pidió {timeAgo(s.at)}</p></div>
                <Decide id={s.id} onDone={load} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>,
    document.body
  );
}
