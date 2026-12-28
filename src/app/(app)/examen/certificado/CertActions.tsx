"use client";

import Link from "next/link";
import { Printer } from "lucide-react";

export function CertActions({ back }: { back: string }) {
  return (
    <div className="cert-actions flex justify-between gap-3 p-4 pt-[max(1rem,env(safe-area-inset-top))]">
      <Link href={back} className="btn btn-dark min-h-11">Volver</Link>
      <button type="button" className="btn btn-dark min-h-11" onClick={() => window.print()}><Printer size={15} /> Guardar en PDF</button>
    </div>
  );
}
