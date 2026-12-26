"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { FeedbackForm } from "@/app/(app)/feedback-onboarding/Form";

/** Tras la llamada con Javi: tres preguntas que hay que contestar para seguir. Sin botón de cerrar, a propósito. */
export function FeedbackGate() {
  const [on, setOn] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const router = useRouter();
  useEffect(() => setOn(true), []);
  useEffect(() => {
    if (!on) return;
    box.current?.focus();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = old; };
  }, [on]);
  if (!on) return null;
  return createPortal(
    <div className="fixed inset-0 z-[96] overflow-y-auto bg-black/60 backdrop-blur-sm fade-in">
      <div className="min-h-full grid place-items-center p-4">
        <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Tu llamada con Javi" className="pop-in w-full max-w-lg rounded-[24px] overflow-hidden bg-surface shadow-2xl outline-none">
          <div className="bg-bg-dark on-dark text-[#f5f4ef] p-6 space-y-2">
            <h2 className="text-[28px] leading-[1.08] font-semibold tracking-[-0.035em]">¿Qué tal tu llamada con Javi?</h2>
            <p className="text-white/70">Tres preguntas, un minuto, y sigues.</p>
          </div>
          <div className="p-6"><FeedbackForm onDone={() => setTimeout(() => router.refresh(), 900)} /></div>
        </div>
      </div>
    </div>,
    document.body
  );
}
