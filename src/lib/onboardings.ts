export type Reason = { motivo: string; frase?: string | null };
export type Onboarding = {
  id: string; user_id: string | null; fathom_url: string; title: string | null; invitee: string | null; recorded_at: string;
  duration_min: number | null; summary: string | null; reasons: Reason[]; points: Record<string, string | null> | null; status: string; notes: string | null;
};
export type OnboardingFeedback = { user_id: string; score: number; why: string; missing: string | null; created_at: string };
export const ONBOARDING_COLS = "id,user_id,fathom_url,title,invitee,recorded_at,duration_min,summary,reasons,points,status,notes";
export const POINTS: [string, string][] = [
  ["punto_partida", "De dónde parte"], ["objetivo_3m", "Objetivo a 3 meses"], ["objetivo_1y", "Objetivo a 1 año"], ["miedos", "Miedos"],
  ["compromiso", "Compromiso"], ["primeros_pasos", "Primeros pasos"], ["ruta_upsell", "Ruta que le encaja"],
];
