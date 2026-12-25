"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Gift, X } from "lucide-react";
import { ReferralForm, ShareLink } from "@/app/(app)/referidos/Invite";

const TABS = [
  { v: "agenda", p: "10 %", t: "Lo cierra el equipo" },
  { v: "cierre", p: "20 %", t: "Lo cierro yo" },
] as const;

/** Todo el programa de referidos sin salir de la ventana: compartir el enlace o apuntar al amigo. */
export function ReferralModal({ url, onClose }: { url: string; onClose: (used: boolean) => void }) {
  const [tab, setTab] = useState<"agenda" | "cierre">("agenda");
  const used = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    box.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") close.current(used.current); };
    window.addEventListener("keydown", esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", esc); document.body.style.overflow = prev; };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[90] overflow-y-auto bg-black/60 backdrop-blur-sm fade-in">
      <div className="min-h-full grid place-items-center p-4">
        <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Trae a un amigo y comisiona" className="pop-in relative w-full max-w-md rounded-[24px] overflow-hidden bg-surface shadow-2xl outline-none">
          <div className="bg-bg-dark on-dark text-[#f5f4ef] p-6 space-y-5">
            <button type="button" onClick={() => onClose(used.current)} className="absolute top-4 right-4 grid place-items-center w-10 h-10 rounded-full bg-white/10 hover:bg-white/20" aria-label="Cerrar"><X size={18} /></button>
            <h2 className="text-[30px] leading-[1.05] font-semibold tracking-[-0.035em] pr-12">Trae a un amigo <span className="em">y comisiona.</span></h2>
            <div className="grid grid-cols-2 gap-2">
              {TABS.map((x) => (
                <button key={x.v} type="button" aria-pressed={tab === x.v} onClick={() => setTab(x.v)} className={`flex flex-col items-start rounded-[16px] p-4 text-left transition-colors ${tab === x.v ? "bg-accent text-on-accent" : "bg-white/10 hover:bg-white/15"}`}>
                  <span className="block text-[32px] leading-none font-semibold tracking-[-0.04em] whitespace-nowrap">{x.p}</span>
                  <span className="block mt-2 text-sm font-medium">{x.t}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="p-6 space-y-4">
            {tab === "agenda" ? (
              <>
                <p className="text-ink-muted">Mándale tu enlace. Ve el vídeo, agenda su llamada y el equipo hace la venta.</p>
                <ShareLink url={url} light onUse={() => { used.current = true; }} />
              </>
            ) : (
              <>
                <p className="text-ink-muted">Apúntalo antes de hablar con él y queda a tu nombre. Cuando te diga que sí, nos avisas en Referidos y te pasamos el enlace de pago.</p>
                <ReferralForm fixed="cierre" onDone={() => { used.current = true; }} />
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

/** Tarjeta de Inicio: abre la misma ventana. */
export function ReferralCard({ url }: { url: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="w-full text-left feed-card p-4 flex items-center gap-3 hover:border-brand transition-colors">
        <span className="grid place-items-center w-10 h-10 rounded-full bg-accent text-on-accent shrink-0"><Gift size={19} /></span>
        <span className="flex-1 min-w-0">
          <span className="block font-semibold">Trae a un amigo</span>
          <span className="block text-sm text-ink-muted">Llévate el 10 %, o el 20 % si lo cierras tú</span>
        </span>
        <ArrowRight size={16} className="text-brand shrink-0" />
      </button>
      {open && <ReferralModal url={url} onClose={() => setOpen(false)} />}
    </>
  );
}
