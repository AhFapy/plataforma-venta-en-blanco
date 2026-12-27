"use client";

import { useState } from "react";
import { Copy } from "lucide-react";

export function CopyReport({ text }: { text: string }) {
  const [msg, setMsg] = useState("Copiar reporte");
  return (
    <button onClick={() => navigator.clipboard.writeText(text).then(() => setMsg("Copiado"), () => setMsg("No se ha podido copiar"))} className="btn btn-brand !py-2">
      <Copy size={15} /> {msg}
    </button>
  );
}
