export type ExamLine = { who: "closer" | "lead"; text: string };
export type ExamItem = {
  prompt?: string; lines?: ExamLine[] | null; options?: string[];
  stage?: string; lead?: string; history?: { lead: string; me: string }[];
  context?: string; objection?: string; audio_url?: string | null;
};
export type ExamStatus = "en_curso" | "corrigiendo" | "entregado" | "apto" | "no_apto";
export type ExamView = {
  id: string; status: ExamStatus; part: number; started: boolean; idx: number; total: number; left: number | null; item: ExamItem | null;
  call: { title: string; persona: string; context: string; offer: string } | null;
};
export type ExamScores = { situacion: number; error: number; llamada: number; voz: number };
export type ExamVoice = { objection: string; path: string | null; secs: number; wait: number; transcript?: string | null; score?: number | null; feedback?: string | null; criteria?: Record<string, number> | null };
export type ExamResult = {
  id: string; user_id: string; name: string | null; status: ExamStatus; started_at: string; finished_at: string | null; graded_at: string | null;
  total: number | null; scores: ExamScores | null; grave: boolean; code: string | null; roleplays: string[]; grade_error: string | null; retry_at?: string | null;
  review: { module: number; title: string | null; ok: number; n: number }[];
  voice: ExamVoice[];
  calls?: { stage: string; lead: string; chose: string; p: number; best: string; grave: boolean }[];
  answers?: { part: "situacion" | "error"; module: number; prompt: string; lines: ExamLine[] | null; bad_line: number | null; line: number | null; chose: string; right: string; explanation: string; pts: number }[];
};

/** Lo que decide qué ve cada uno en /examen. `exempt`: ya estaba antes de abrir el examen (o es del equipo). */
export type ExamInfo = { exempt: boolean; need: number; done: number; ready: boolean; last: { id: string; status: ExamStatus; retry_at: string | null } | null };

export const PARTS = [
  { key: "situacion", title: "Situaciones", min: 12, weight: 35, desc: "20 momentos reales de una venta. Elige qué harías tú. No puedes volver atrás." },
  { key: "error", title: "Caza el error", min: 5, weight: 15, desc: "Tres trozos de llamada. Marca la primera frase donde se rompe y di por qué." },
  { key: "llamada", title: "La llamada", min: 8, weight: 25, desc: "Un lead que no conoces, de principio a fin. Nadie te dirá si vas bien." },
  { key: "voz", title: "Tu voz", min: 5, weight: 25, desc: "Oyes tres objeciones y contestas hablando. Un minuto como mucho y una sola toma." },
] as const;
export const MINUTES = 30;
export const ROLEPLAYS = 7;
/** Enlace de compartir de Fathom, sin parámetros. Los de /calls/ no valen: solo los abre su dueño. */
export function fathomShare(s: string) {
  const m = s.trim().match(/^(?:https?:\/\/)?(?:www\.)?(fathom\.video\/share\/[A-Za-z0-9_-]+)\/?(?:[?#].*)?$/);
  return m ? `https://${m[1]}` : null;
}
export const PASS = { total: 75, llamada: 60, voz: 60 };
export const CRITERIA: Record<string, string> = { escucha: "Escucha", pregunta: "Pregunta", sin_presion: "Sin presión", claridad: "Claridad", avance: "Avance" };
export const STATUS: Record<ExamStatus, string> = { en_curso: "Sin terminar", corrigiendo: "Corrigiendo", entregado: "Entregado", apto: "Apto", no_apto: "No apto" };
