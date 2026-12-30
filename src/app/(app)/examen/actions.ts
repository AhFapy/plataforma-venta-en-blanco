"use server";

import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { fathomShare, ROLEPLAYS, type ExamResult, type ExamView } from "@/lib/examen";
import { pedirCorreccion } from "@/lib/examen-voz";

type R = { data?: ExamView; error?: string };

async function call(fn: string, args: Record<string, unknown>): Promise<R> {
  const { supabase } = await requireMember();
  const { data, error } = await supabase.rpc(fn, args);
  if (error) return { error: "Se ha cortado la conexión. Tu respuesta anterior está guardada: inténtalo otra vez." };
  const v = data as ExamView;
  if (v.status === "corrigiendo") await pedirCorreccion(v.id);
  return { data: v };
}

export async function examStart(links: string[]): Promise<{ error: string }> {
  const { supabase } = await requireMember();
  const ok = new Set(links.map(fathomShare).filter(Boolean));
  if (ok.size !== ROLEPLAYS) return { error: `Hacen falta ${ROLEPLAYS} enlaces de Fathom distintos.` };
  const { data, error } = await supabase.rpc("exam_start", { p_links: [...ok] });
  if (error) return { error: error.message === "faltan clases" ? "Primero termina los módulos 1 a 9, hasta Objeciones." : "No se ha podido empezar. Recarga la página e inténtalo de nuevo." };
  redirect(`/examen/${(data as ExamView).id}`);
}
export async function examState(id: string) { return call("exam_state", { p_id: id }); }
export async function examBegin(id: string) { return call("exam_begin", { p_id: id }); }
export async function examAnswer(id: string, part: number, idx: number, option: number, line: number | null = null) {
  return call("exam_answer", { p_id: id, p_part: part, p_idx: idx, p_option: option, p_line: line });
}
export async function examVoice(id: string, idx: number, path: string | null, secs: number, heard: string | null) {
  return call("exam_voice_done", { p_id: id, p_idx: idx, p_path: path, p_secs: Math.round(secs), p_heard: heard });
}
export async function examResult(id: string, kick: boolean) {
  const { supabase } = await requireMember();
  const { data } = await supabase.rpc("exam_result", { p_id: id });
  const r = data as ExamResult | null;
  if (kick && r?.status === "corrigiendo") await pedirCorreccion(id);
  return r;
}
