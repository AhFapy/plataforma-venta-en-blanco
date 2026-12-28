"use client";

import { useFormStatus } from "react-dom";
import { ArrowRight } from "lucide-react";

export function StartButton() {
  const { pending } = useFormStatus();
  return <button className="btn btn-dark min-h-11" disabled={pending}>{pending ? "Preparando…" : <>Empezar el examen <ArrowRight size={15} /></>}</button>;
}
