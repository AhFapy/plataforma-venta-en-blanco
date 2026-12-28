"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import type { NewBadge } from "@/lib/entrena/types";

export type QuizResult = { score: number; total: number; passed: boolean; first_pass: boolean; results: { id: string; ok: boolean; correct: number; explanation: string | null }[]; badges?: NewBadge[] };

export async function checkAnswer(questionId: string, answer: number) {
  const { supabase } = await requireMember();
  const { data, error } = await supabase.rpc("quiz_check", { p_question: questionId, p_answer: answer });
  if (error) return { error: "No se ha podido comprobar. Inténtalo de nuevo." };
  return { data: data as { ok: boolean; correct: number; explanation: string | null } };
}

export async function submitQuiz(moduleId: string, answers: number[]): Promise<{ error?: string; result?: QuizResult }> {
  const { supabase } = await requireMember();
  const { data, error } = await supabase.rpc("submit_quiz", { p_module: moduleId, p_answers: answers.map((a) => (Number.isInteger(a) ? a : -1)) });
  if (error) return { error: "No se ha podido corregir. Inténtalo de nuevo." };
  revalidatePath("/", "layout");
  return { result: data as QuizResult };
}

export type OpenResult = { status: "bien" | "mejorable"; feedback: string };

/** Guarda la respuesta escrita y espera a que la IA la corrija (la clave vive en el panel). */
export async function submitOpen(questionId: string, body: string): Promise<{ error?: string; unavailable?: boolean; result?: OpenResult }> {
  const { supabase } = await requireMember();
  const { data: id, error } = await supabase.rpc("quiz_open_submit", { p_question: questionId, p_body: body });
  if (error) {
    if (error.message.includes("corta")) return { error: "Desarróllala un poco más." };
    if (error.message.includes("larga")) return { error: "Es demasiado larga. Resúmela un poco." };
    if (error.message.includes("limite")) return { error: "Has llegado al máximo de intentos por hoy en esta pregunta. Sigue y vuelve mañana.", unavailable: true };
    return { error: "No se ha podido enviar. Inténtalo de nuevo." };
  }
  try {
    await fetch("https://panel.trudsales.com/api/quiz/abierta", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }), signal: AbortSignal.timeout(45000),
    });
  } catch (e) { console.error("quiz: no se ha podido corregir la abierta", e); }
  const { data } = await supabase.from("quiz_open_answers").select("status,feedback").eq("id", id).single();
  if (data?.status === "bien" || data?.status === "mejorable") return { result: { status: data.status, feedback: data.feedback ?? "" } };
  return { error: "Ahora mismo no podemos corregirla. Prueba otra vez o sigue: no te cuenta para la nota.", unavailable: true };
}
