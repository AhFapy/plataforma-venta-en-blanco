"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { acceptRules, markRulesSeen } from "@/app/rules-actions";
import { RulesList } from "@/components/RulesList";

/** Para quien entró antes de que hubiera normas: las acepta una vez y sigue. Sin botón de cerrar, a propósito. */
export function RulesGate() {
  const [on, setOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const router = useRouter();
  useEffect(() => setOn(true), []);
  useEffect(() => {
    if (!on) return;
    markRulesSeen().catch(() => {});
    box.current?.focus({ preventScroll: true });
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = old; };
  }, [on]);
  if (!on) return null;
  return createPortal(
    <div className="fixed inset-0 z-[96] overflow-y-auto bg-black/60 backdrop-blur-sm fade-in">
      <div className="min-h-full grid place-items-center p-4">
        <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Normas de Venta en Blanco" className="pop-in w-full max-w-xl rounded-[24px] overflow-hidden bg-surface shadow-2xl outline-none">
          <div className="bg-bg-dark on-dark text-[#f5f4ef] p-6">
            <h2 className="text-[28px] leading-[1.08] font-semibold tracking-[-0.035em]">Las normas <span className="em">de la casa.</span></h2>
          </div>
          <div className="p-6 space-y-6">
            <RulesList />
            {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
            <button type="button" disabled={pending} className="btn btn-brand w-full justify-center" onClick={() => start(async () => { const r = await acceptRules(); if (r.error) setError(r.error); else router.refresh(); })}>
              {pending ? "Guardando…" : "Las acepto"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
